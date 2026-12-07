"""Register individual worn-view garment photos to the angular fitting-room bases.

Each input is an approved ImageGen triptych in left, rear, right order. Write
cropped transparent WebP plates and preview composites to a staging directory
so the visible result can be checked before changing the browser manifest.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from refine_profile_clothing import dyed_profile, fit_rear_jacket, fit_rear_shoulders, fit_rear_tee

from register_turntable_review import (
    ANGLES, BOARDS, SOURCES, X, Y, cover_rear_hair_seam, fill_foundation,
)

ITEMS = {
    'top16': (103, 287, 'blue'),
    'top1': (103, 344, 'grey'),
    'top4': (94, 352, 'red-hood'),
    'top5': (104, 272, 'white'),
    'top8': (99, 334, 'gingham'),
    'top9': (99, 410, 'olive'),
    'top10': (96, 403, 'varsity'),
    'dress2': (103, 444, 'forest'),
    'dress11': (108, 449, 'feather'),
    'dress13': (102, 457, 'wine'),
}

LONG_SLEEVES = {'top1', 'top4', 'top9', 'top10', 'dress2', 'dress11', 'dress13'}


def subject_mask(panel):
    """Find the body against the nearly uniform studio backdrop."""
    colors = panel.astype(np.float32)
    width = colors.shape[1]
    border = max(2, round(width * .035))
    edge = np.concatenate((colors[:, border:border * 3], colors[:, -3 * border:-border]), axis=1)
    background = np.median(edge, axis=1, keepdims=True)
    foreground = np.uint8(np.max(np.abs(colors - background), axis=2) > 19)
    foreground[:, :border] = 0
    foreground[:, -border:] = 0
    n, ids, stats, centers = cv2.connectedComponentsWithStats(foreground)
    if n < 2:
        raise ValueError('No figure found in triptych')
    # White shirts can split the silhouette into head and leg components.
    # Keep both and drop only thin panel dividers, shadows and isolated specks.
    areas = stats[:, cv2.CC_STAT_AREA]
    keep = ((areas > areas[1:].max()*.05) & (stats[:,cv2.CC_STAT_WIDTH] > width*.075) &
            (centers[:,0] > width*.12) & (centers[:,0] < width*.88))
    keep[0] = False
    return keep[ids], background[:, 0]


def span(mask, row, radius):
    track = np.flatnonzero(mask[max(0, row-radius):row+radius+1].any(axis=0))
    if not track.size:
        raise ValueError('No silhouette at registration landmark')
    return track[0], track[-1]


def register_photo(panel, base):
    subject, background = subject_mask(panel)
    # The camera should be parallel. Infer scale from the head-to-floor
    # landmarks and use the same scale on both axes, even on portrait sheets.
    rows = np.flatnonzero(subject.sum(axis=1) > subject.shape[1] * .018)
    dst_rows = np.flatnonzero((base[:, :, 3] > 160).sum(axis=1) > 12)
    if not rows.size or not dst_rows.size:
        raise ValueError('Empty person outline')
    src_top, src_bottom = rows[0], rows[-1]
    dst_top, dst_bottom = dst_rows[0], dst_rows[-1]
    scale = (src_bottom-src_top) / (dst_bottom-dst_top)
    knots = np.array([.08, .31, .60, .94])
    srows = np.rint(src_top + (src_bottom-src_top)*knots).astype(int)
    drows = np.rint(dst_top + (dst_bottom-dst_top)*knots).astype(int)
    target = base[:, :, 3] > 180
    align = []
    for sy, dy in zip(srows, drows):
        sl, sr = span(subject, sy, 4)
        dl, dr = span(target, dy, 7)
        align.append((sl+sr)/2 - scale*(dl+dr)/2)
    dx = np.interp(Y, drows / 2.4, align)
    mx = np.float32((X*2.4+128)*scale+dx)
    my = np.float32((Y*2.4-dst_top)*scale+src_top)
    photo = cv2.remap(panel, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    bg = background[np.int32(np.clip(my[:,0],0,len(background)-1))]
    coverage = cv2.remap(np.uint8(subject), mx, my, cv2.INTER_NEAREST) > 0
    valid = (mx >= 2) & (mx < panel.shape[1]-2) & (my >= 0) & (my < panel.shape[0]-1)
    return photo, coverage, bg, valid


def cloth_color(palette, photo, foreground, background):
    red, green, blue = photo.astype(np.int16).transpose(2, 0, 1)
    brightest = photo.max(axis=2)
    darkest = photo.min(axis=2)
    chroma = brightest.astype(np.int16)-darkest
    contrast = np.max(np.abs(photo-background[:,None,:]),axis=2)
    opaque = foreground | (contrast > 8)
    soft_neutral = opaque & (red-blue < 30) & (green-blue < 17)
    red_fabric = (red-green>24) & (green<red*.73) & (blue>green*.76)
    gold = (red > 135) & (green > 68) & (red-green>19) & (blue<green*.63)
    colors = {
        'blue': (blue-red > 12) & (green-red>1),
        'grey': soft_neutral & (chroma < 32) & (contrast > 12) & (brightest < 231),
        'white': (red > 160) & (blue > red-12) & (blue > green-13) & (contrast > 5),
        'gingham': soft_neutral & (chroma < 34) & (contrast > 16),
        'olive': (green > 25) & (red > 22) & (red-green < 27) & (green-blue > 12) & (red-blue > 12) & (red < 163),
        'forest': (green >= red-6) & (green > blue+4) & (chroma < 70) & (brightest < 154),
        'wine': red_fabric & (red < 208),
        'feather': soft_neutral & (red > 90) & (contrast > 7) & (brightest < 229),
        'red-hood': red_fabric | gold | ((green > red) & (green > blue+13)),
        'varsity': (red_fabric & (red < 172)) | gold,
    }
    return colors[palette]


def remove_specks(mask, coverage=.018):
    n, labels, stats, _ = cv2.connectedComponentsWithStats(np.uint8(mask))
    if n < 2:
        return mask
    areas = stats[:, cv2.CC_STAT_AREA]
    ids = np.flatnonzero(areas >= max(35, areas[1:].max() * coverage))
    return np.isin(labels, ids[ids != 0])


def borrow_fabric(layer, selection, gap):
    """Extend an adjacent photographed edge across a small alignment gap."""
    solid = layer[:,:,3] > 165
    distance, labels = cv2.distanceTransformWithLabels(
        np.uint8(~solid),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    holes=selection & ~solid & (distance < gap)
    layer[holes] = layer[solid][labels[holes]-1]


def register_gingham_back(base):
    """Extract the continuous back panel from the dedicated rear try-on."""
    panel = np.asarray(Image.open(SOURCES/'top8-back-worn.webp').convert('RGB'))
    # Coordinates traced on the 493 × 740 source review.
    outline = [(180,174),(313,174),(323,187),(354,201),(371,227),(383,265),
               (354,283),(333,292),(321,339),(317,381),(324,419),(347,469),
               (316,482),(282,488),(240,490),(195,488),(151,477),(140,467),
               (157,427),(171,381),(166,337),(153,294),(119,280),(105,263),
               (113,234),(130,208),(165,193)]
    guide = np.zeros(panel.shape[:2],np.uint8)
    contour = np.int32(np.rint(np.array(outline)*[panel.shape[1]/493,panel.shape[0]/740]))
    cv2.fillPoly(guide,[contour],1)
    red,green,blue = panel.astype(np.int16).transpose(2,0,1)
    neutral=(red-green<13)&(green-blue<10)&(red-blue<23)
    grey=cv2.cvtColor(panel,cv2.COLOR_RGB2GRAY)
    weave=cv2.erode(grey,np.ones((11,11),np.uint8))<130
    matte=cv2.morphologyEx(np.uint8((guide!=0)&neutral&weave),cv2.MORPH_CLOSE,
                           np.ones((5,5),np.uint8))
    matte=np.uint8(remove_specks(matte,coverage=.015))*255
    # Use the same framing as the on-model edit at (145, 0)–(879, 1101).
    px=(X*2.4+128-145) * panel.shape[1]/734
    py=np.interp(Y*2.4,[0,257,389,525,685,752,1101],[0,257,390,517,710,752,1101])
    py*=panel.shape[0]/1101
    pixels=np.dstack((panel,cv2.GaussianBlur(matte,(3,3),.55)))
    layer=cv2.remap(pixels,np.float32(px),np.float32(py),cv2.INTER_LINEAR)
    r,g,b=base[:,:,:3].astype(np.int16).transpose(2,0,1)
    base_hair=(r<154)&(g<114)&(b<97)&(r-g>14)&(Y<190)
    # The generated hair lies a few pixels away from the fixed hairstyle.
    # Continue the grid from a continuous panel directly below the hairline.
    hair_mask = cv2.morphologyEx(np.uint8(base_hair),cv2.MORPH_CLOSE,
                               np.ones((7,7),np.uint8))
    contours, _ = cv2.findContours(hair_mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    cv2.drawContours(hair_mask,contours,-1,1,cv2.FILLED)
    base_hair = hair_mask!=0
    hair_distance = cv2.distanceTransform(np.uint8(~base_hair),cv2.DIST_L2,5)
    fringe = (X>109)&(X<211)&(Y>119)&(Y<204)&~base_hair&(hair_distance<29)
    rows, cols = np.where(fringe)
    cloth = layer[rows+175,cols]
    weight = np.clip((29-hair_distance[rows,cols])/14,0,1)
    weight *= np.clip((rows-285)/12,0,1)
    original = layer[rows,cols]
    weight = np.where((original[:,3]<195)&(weight>.12),1,weight)
    weight = np.where(cloth[:,3]>220,weight,0)[:,None]
    layer[rows,cols] = np.uint8(np.rint(cloth*weight+original*(1-weight)))
    # Reuse only verified fabric to cover small exposed tank/shorts edges.
    tank=(Y>112)&(Y<235)&(X>102)&(X<218)&(base[:,:,3]>223)&(r>148)&(r-b<19)
    borrow_fabric(layer,tank&~base_hair,22)
    shoulder=(Y>113)&(Y<144)&((X<117)|(X>201))&(r-g>24)&(g-b>10)&(base[:,:,3]>223)
    borrow_fabric(layer,shoulder&~base_hair,18)
    layer[base_hair]=0
    fit_gingham_back_rim(layer, base)
    return layer


def fit_gingham_back_rim(layer, base):
    # The donor studio is nearly the same white as the checks. Trace the
    # repeating black yarn along the outline and retain the white yarn inside.
    grey = cv2.cvtColor(layer[:,:,:3],cv2.COLOR_RGB2GRAY)
    yarn = (grey<150)&(layer[:,:,3]>185)
    x = np.arange(layer.shape[1])
    y = np.arange(layer.shape[0])
    rows = [431,450,470,494,523,549,573,595,617,638]
    left_guide = np.interp(y,rows,[383,383,387,397,403,406,401,392,381,373])
    right_guide = np.interp(y,rows,[635,630,629,619,614,611,615,621,634,643])
    # The overhanging sleeve caps run downward while the top of each
    # shoulder crosses the image horizontally. Trace that seam by column.
    for lo,hi in ((322,421),(603,701)):
        sample = np.where(yarn[246:405,lo:hi],y[246:405,None],1024).min(axis=0).astype(np.float32)
        sample = cv2.GaussianBlur(cv2.medianBlur(sample[:,None],5),(1,7),1.5)[:,0]
        for col in range(lo,hi):
            edge=sample[col-lo]
            fixed=np.flatnonzero(base[245:402,col,3]>184)+245
            if not fixed.size or not 252<edge<399 or abs(edge-fixed[0])>23:
                continue
            target=min(edge,fixed[0]-1.)
            d=y-target
            use=(d>=-12)&(d<20)
            w=np.clip((20-d[use])/12,0,1)*min(1,(col-lo)/6,(hi-col)/6)
            sy=edge+np.clip(d[use],3.5,22)
            for c in range(3):
                layer[use,col,c]=np.rint(np.interp(sy,y,layer[:,col,c])*w+layer[use,col,c]*(1-w))
            layer[use,col,3]=np.rint(255*np.clip(d[use]+.65,0,1)*w+layer[use,col,3]*(1-w))
    # Through the sleeve joins the source cutout retained narrow donor
    # skin strokes. Replace only those strokes with neighbouring checks.
    for row in range(360,436):
        left=np.interp(row,[360,375,394,411,435],[368,373,379,385,391])
        right=np.interp(row,[360,375,394,411,435],[655,650,642,635,628])
        for seam,inward in ((left,1),(right,-1)):
            r,g,b=layer[row,:,:3].astype(np.int16).T
            stain=(np.abs(x-seam)<8)&(r-g>11)&(r-b>15)
            cols=np.flatnonzero(stain)
            if cols.size:
                layer[row,cols]=layer[row,cols+inward*9]
    for side,guide in ((1,left_guide),(-1,right_guide)):
        near = yarn & (np.abs(x-guide[:,None])<22)
        edge = np.where(near,x,1024 if side==1 else -1)
        rim = (edge.min(1) if side==1 else edge.max(1)).astype(np.float32)
        rim = cv2.GaussianBlur(cv2.medianBlur(rim[:,None],5),(1,7),1.5)[:,0]
        for row in range(431,638):
            edge = rim[row]
            if not 268<edge<761:
                continue
            target = guide[row] if row<500 else edge
            if row>559:
                waist = (np.interp(row,[559,575,597,618,638],[412,406,397,389,380]) if side==1 else
                         np.interp(row,[559,575,597,618,638],[614,619,630,640,647]))
                target = min(edge,waist) if side==1 else max(edge,waist)
            d = side*(x-target)
            use = (d>=-13)&(d<=22)
            mix = np.clip((22-d[use])/15,0,1)*min(1,(row-431)/9,(638-row)/10)
            sample = edge+side*np.clip(d[use],2.5,23)
            for c in range(3):
                color = np.interp(sample,x,layer[row,:,c])
                layer[row,use,c] = np.rint(color*mix+layer[row,use,c]*(1-mix))
            coverage = np.clip(d[use]+.65,0,1)
            layer[row,use,3] = np.rint(255*coverage*mix+layer[row,use,3]*(1-mix))


def make_layer(key, photo, foreground, background, valid, base, view):
    start, end, palette = ITEMS[key]
    zones = (Y >= start) & (Y <= end) & (X > 46) & (X < 275) & valid
    if key == 'top16':
        zones &= (X > 82) & (X < 241)
    candidate = cloth_color(palette, photo, foreground, background) & zones
    if key == 'top1':
        # The contrast try-on has a navy skirt under the gray ribbed hem.
        candidate &= (photo.min(axis=2) > 75) & foreground
    # The slight close reconnects seams and patterned yarn. Restrict expansion
    # to the body silhouette or a one-pixel photographic fringe.
    radius = 13 if palette in ('white','gingham','feather') else 7
    closed = cv2.morphologyEx(np.uint8(candidate), cv2.MORPH_CLOSE,
                              cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(radius,radius))) > 0
    foreground_edge = cv2.dilate(np.uint8(foreground), np.ones((3,3),np.uint8)) > 0
    keep = candidate | (closed & foreground_edge)
    if key == 'top8':
        # The checkerboard knit has persistent high-frequency detail. Fabric
        # classification alone also caught pale shorts and smooth backdrop.
        grey = cv2.cvtColor(photo,cv2.COLOR_RGB2GRAY).astype(np.float32)
        fine = np.abs(grey-cv2.GaussianBlur(grey,(0,0),3))
        texture = cv2.GaussianBlur(fine,(0,0),5)
        keep &= texture > (4.6 if view==1 else 3.9)
        keep = cv2.morphologyEx(np.uint8(keep),cv2.MORPH_CLOSE,np.ones((7,7),np.uint8))>0
    if key=='top1' and view!=1:
        # The pumpkin artwork reaches the front-facing profile seam.
        ink = (Y > 143) & (Y < 239) & ((X < 142) if view == 0 else (X > 184))
        keep |= ink & foreground & zones
    if key=='top9':
        # The narrow black stripes should remain opaque across the knit.
        dark = (photo.max(axis=2) < 105) & foreground & zones & (Y > 189)
        stitched = cv2.dilate(np.uint8(closed), np.ones((13,7),np.uint8)) > 0
        keep |= dark & stitched
    if key in ('top10','dress13'):
        stripe = (photo.min(axis=2)>143) & foreground & zones
        stitched = cv2.dilate(np.uint8(closed), np.ones((13,5),np.uint8)) > 0
        keep |= stripe & stitched
    if palette in ('grey','red-hood','varsity','white'):
        # Preserve the design printed inside a contiguous panel, not just the
        # base dye color. Real gaps between sleeve and waist stay transparent.
        mask = np.uint8(keep)
        contours, hierarchy = cv2.findContours(mask,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
        if hierarchy is not None:
            for contour, part in zip(contours,hierarchy[0]):
                if part[3] != -1 and cv2.contourArea(contour) < 15000:
                    cv2.drawContours(mask,[contour],0,1,cv2.FILLED)
        keep = mask > 0

    red, green, blue = base[:,:,:3].astype(np.int16).transpose(2,0,1)
    skin = (red-green>23) & (green-blue>9) & (base[:,:,3]>130)
    figure_hair = (red < 119) & (green < 94) & (blue < 80) & (base[:,:,3]>100) & (Y < 203)
    finger_rows=[326,338,353,369,378]
    near_left = ((X>np.interp(Y,finger_rows,[145,138,138,145,149])) &
                 (X<np.interp(Y,finger_rows,[171,168,166,159,152])))
    near_right = ((X>np.interp(Y,finger_rows,[154,152,158,162,166])) &
                  (X<np.interp(Y,finger_rows,[182,185,184,175,169])))
    side_fingers = (near_left, (X < 95) | (X > 224), near_right)[view]
    if key in LONG_SLEEVES:
        # Exposed fingers stay above the sleeve and any long hem.
        keep &= ~(side_fingers & skin & (Y >= (333,329,331)[view]) & (Y < 365))
        if key != 'dress11':
            shoulder_gap = (Y > 124) & (Y < 253)
        else:
            shoulder_gap = (Y > 155) & (Y < 254)
    else:
        shoulder_gap = (Y > 114) & (Y < 224)
    if key == 'top9' and view != 1:
        # The open far-side edge lies behind the torso in these strict
        # profiles. Keep the near edge and the original opening at the neck.
        far_placket = (X < 133) if view == 0 else (X > np.interp(Y,[175,315,339],[198,198,194]))
        keep &= ~((Y > 175) & far_placket)
    if key in {'top4','top10','dress13'}:
        r,g,b = photo.astype(np.int16).transpose(2,0,1)
        donor_skin=(r>95)&(r-g>23)&(r-g<64)&(g-b>11)&(g-b<r-g+8)
        keep &= ~(donor_skin & (Y > 312))
    keep &= ~figure_hair
    keep = remove_specks(keep)
    alpha = cv2.GaussianBlur(np.uint8(keep)*255,(3,3),.55)
    layer = np.dstack((photo,alpha))
    if key not in {'dress11','top9','top8'}:
        fill_foundation(layer,base,shoulder_gap,24)
    if key == 'top16':
        fill_foundation(layer,base,(Y > 106) & (Y < 190),35)
    if key == 'top8':
        # Fill only the underlying white tank near the altered side seams.
        fill_foundation(layer,base,(Y > 115) & (Y < 253),44)
    if key in {'top4','top10','dress13'}:
        wrist = (333,329,331)[view]
        sleeve = skin & (Y>118) & (Y<wrist)
        borrow_fabric(layer, sleeve, 24)
        if key=='top10':
            layer[skin & side_fingers & (Y >= wrist-4)] = 0
    if key.startswith('dress') and view != 1:
        wrist = (333,329,331)[view]
        aligned_hand = (Y>=wrist) & (Y < 374) & side_fingers & skin
        # The fixed body's hand remains visible. Close small notches
        # alongside it where the generated hand was a few pixels wider.
        opaque = layer[:,:,3]>170
        enclosed = np.maximum.accumulate(opaque,axis=1) & np.maximum.accumulate(opaque[:,::-1],axis=1)[:,::-1]
        near_hand = (cv2.dilate(np.uint8(aligned_hand),np.ones((51,39),np.uint8))!=0)
        borrow_fabric(layer,near_hand & enclosed & ~aligned_hand & (Y>=wrist),29)
        layer[aligned_hand]=0
    if view == 1 and key in LONG_SLEEVES and palette != 'feather':
        wear_color = cloth_color(palette,photo,foreground,background)
        cover_rear_hair_seam(layer,base,wear_color)
    layer[figure_hair] = 0
    if key == 'top1':
        r,g,b = photo.astype(np.int16).transpose(2,0,1)
        yarn = (np.maximum.reduce([r,g,b])-np.minimum.reduce([r,g,b])<16) & (g>85)
        layer[(Y>273) & ~yarn] = 0
        finish_sweatshirt(layer, base, yarn, view)
    if key == 'top5' and view != 1:
        # Pigments inside the printed butterfly are part of the white tee.
        # Recover the photographic print before the near-white fabric mask
        # and subsequent foundation repair replace its colored pixels.
        chest = (X < 170) if view == 0 else (X > 166)
        # The pale areas between the butterfly wings can match the background
        # threshold. Close only small internal holes in the subject silhouette.
        adjacent = cv2.dilate(np.uint8(layer[:,:,3] > 190), np.ones((23,23),np.uint8)) != 0
        subject = cv2.morphologyEx(np.uint8(foreground),cv2.MORPH_CLOSE,np.ones((13,13),np.uint8))
        artwork = chest & (Y>125) & (Y<231) & ((subject!=0) | (layer[:,:,3]>160)) & adjacent
        layer[artwork,:3] = photo[artwork]
        layer[artwork,3] = 255
        restore_tee_hem(layer, photo, base, view)
        fit_tee_profile(layer, photo, view)
    if key == 'top5' and view == 1:
        fit_rear_tee(layer, photo)
    if key in ('top4', 'top10'):
        clean_jacket_cuffs(layer, key, photo, view)
    if key == 'top10' and view == 1:
        restore_gold_back(layer, photo, base)
        fit_rear_jacket(layer, photo)
    dyed_profile(layer, photo, base, key, ANGLES[view])
    if view == 1 and key in {'top5', 'top10', 'dress13'}:
        fit_rear_shoulders(layer, base, photo, key)
    return layer


def finish_sweatshirt(layer, base, yarn, view):
    # Mixed pixels at the edge of the navy skirt can appear neutral gray.
    # The sweatshirt is a single connected panel, with solid cuffs and sleeves.
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    solid = cv2.morphologyEx(np.uint8(layer[:,:,3]>130), cv2.MORPH_OPEN, kernel)
    outlines, _ = cv2.findContours(solid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    matte = np.zeros_like(solid)
    cv2.drawContours(matte, [max(outlines, key=cv2.contourArea)], -1, 1, cv2.FILLED)
    r,g,b = base[:,:,:3].astype(np.int16).transpose(2,0,1)
    skin = (r-g>20) & (g-b>9) & (base[:,:,3]>225)
    # Cover the fixed upper arm at the deep fold under each sleeve.
    if view == 1:
        arm = (Y>143) & (Y<203) & (((X>91)&(X<111)) | ((X>212)&(X<230)))
    else:
        arm = (Y>129) & (Y<184)
    near = cv2.dilate(matte, np.ones((19,19),np.uint8)) != 0
    matte[arm & skin & near] = 1
    # A fold at the wrist of the source may reveal a notch of the fixed
    # forearm when the two models differ by a few pixels.
    cuff = (Y>291) & (Y<312) & skin
    closed = cv2.morphologyEx(matte, cv2.MORPH_CLOSE, np.ones((15,15),np.uint8))
    matte[cuff & (closed!=0)] = 1
    textile = (layer[:,:,3]>190) & yarn & (matte!=0)
    distance, labels = cv2.distanceTransformWithLabels(
        np.uint8(~textile), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    missing = (matte!=0) & ((layer[:,:,3]<160) | (arm & ~yarn & skin))
    fill = missing & (distance < 24)
    layer[fill,:3] = layer[textile,:3][labels[fill]-1]
    matte[missing & ~fill] = 0
    layer[:,:,3] = cv2.GaussianBlur(matte*255,(3,3),.55)
    if view == 2:
        rows = Y*2.4
        cols = X*2.4+128
        # Fit the near ribbed cuff around the photographed fixed wrist.
        # Move the knit texture with its edge to keep the ribbing continuous.
        spread = np.interp(rows,[737,746,760,777,786,792],[0,5,10,16,17,0],left=0,right=0)
        spread *= np.clip((556-cols)/37,0,1)
        region = (spread>0) & (cols>480) & (cols<556)
        cuff = cv2.remap(layer,np.float32(cols+spread),np.float32(rows),cv2.INTER_LINEAR)
        layer[region] = cuff[region]
        # Two donor hair pixels still hang from the back edge of the knit.
        edge = np.interp(rows,[412,425,441,452,461],[411,411,411,410,409])
        fringe = (rows>412) & (rows<461) & (cols<edge+1)
        layer[fringe,3] = np.uint8(layer[fringe,3]*np.clip(cols[fringe]-edge[fringe]+1,0,1))


def restore_tee_hem(layer, photo, base, view):
    # Trace the lower edge of the knotted tee. The donor's white shorts have
    # essentially the same color; the seam, not brightness, separates them.
    cols = X * 2.4 + 128
    rows = Y * 2.4
    if view == 0:
        anchors = [415,431,444,457,481,523,579,612,633,641]
        heights = [617,636,636,627,638,649,656,656,652,649]
        rear = (cols>565) & (cols<np.interp(rows,[516,545,580,610,632,656],[594,600,610,617,626,635]))
    else:
        anchors = [404,421,445,468,523,551,568,590,603,622,638]
        heights = [648,654,657,658,650,643,637,626,637,634,611]
        rear = (cols<477) & (cols>np.interp(rows,[516,545,580,610,632,658],[459,451,439,431,424,414]))
    hem = np.interp(cols, anchors, heights)
    band = (rows>516) & (rows<=hem)
    r,g,b = photo.astype(np.int16).transpose(2,0,1)
    fabric = band & (rear | (rows>576)) & (cols>anchors[0]) & (cols<anchors[-1]) & (b>r-2) & (b>g+1) & (b>151)
    layer[fabric,:3] = photo[fabric]
    layer[fabric,3] = 255
    r,g,b = base[:,:,:3].astype(np.int16).transpose(2,0,1)
    near_arm = (r-g>24) & (g-b>11) & (base[:,:,3]>226)
    if view==0:
        near_arm &= cols<np.interp(rows,[516,545,576,610,645,657],[600,596,589,583,576,573])
    else:
        near_arm &= cols>np.interp(rows,[516,545,576,610,645,657],[451,454,459,463,470,473])
    layer[band & rear & near_arm] = 0
    usable = rear & fabric & ~near_arm
    distance, labels = cv2.distanceTransformWithLabels(
        np.uint8(~usable),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    gaps = band & rear & ~near_arm & ~usable & (distance<34)
    layer[gaps,:3] = photo[usable][labels[gaps]-1]
    layer[gaps,3] = 255
    layer[rows>hem] = 0


def fit_tee_profile(layer, photo, view):
    """Register both sides of the photographed near arm independently."""
    rows = [434,451,476,493,511,531,547,562,578,593,609,629,646,658]
    if view==0:
        outward = 1
        donor_front = [547,546,548,547,548,550,552,547,542,538,533,528,525,522]
        donor_back = [628,626,624,621,617,613,609,607,602,598,594,589,584,580]
        arm_front = [526,527,527,528,530,534,537,533,528,524,520,516,513,511]
        arm_back = [612,610,605,602,599,596,594,592,589,586,582,577,573,569]
        back_width = [20,12,6,1,0,0,0,0,2,10,19,33,45,54]
    else:
        outward = -1
        donor_front = [509,510,508,507,507,503,503,507,512,516,519,521,524,525]
        donor_back = [429,430,432,435,439,442,445,446,450,452,456,460,465,468]
        arm_front = [523,522,522,522,521,517,516,519,523,526,530,532,533,534]
        arm_back = [438,442,446,450,453,455,457,458,460,461,463,467,471,474]
        back_width = [27,19,10,6,4,4,3,3,7,10,20,33,46,58]
    coords = np.arange(layer.shape[1])
    # Follow the photographed chest outline through the butterfly print.
    # Printed pigments and the white cotton have different thresholds.
    background = np.median(photo[:,260:320],axis=1)
    contrast = np.max(np.abs(photo-background[:,None,:]),axis=2)
    domain = (coords>407)&(coords<541) if view==0 else (coords>534)&(coords<668)
    side = (contrast>6)&domain[None,:]
    front_edge = np.where(side,coords,1024).min(axis=1) if view==0 else np.where(side,coords,-1).max(axis=1)
    smooth = cv2.GaussianBlur(cv2.medianBlur(front_edge.astype(np.float32)[:,None],5),(1,9),1.8)[:,0]
    for y in range(312,591):
        edge = smooth[y]
        inward = outward*(coords-edge)
        band = (inward>=-35)&(inward<=39)
        weight = np.clip((39-inward[band])/14,0,1)*min(1,(y-312)/12,(591-y)/8)
        sample=edge+outward*np.maximum(inward[band],1.1)
        for c in range(3):
            cotton=np.interp(sample,coords,photo[y,:,c])
            layer[y,band,c]=np.rint(cotton*weight+layer[y,band,c]*(1-weight))
        alpha=255*np.clip(inward[band]+.65,0,1)
        layer[y,band,3]=np.rint(alpha*weight+layer[y,band,3]*(1-weight))
    for y in range(rows[0],rows[-1]+1):
        front,back,src_front,src_back,width = (
            np.interp(y,rows,curve) for curve in (arm_front,arm_back,donor_front,donor_back,back_width))
        # The opening under the short sleeve moves smoothly into the fixed
        # arm. At the other end keep the original seam of the knotted tee.
        mix = np.clip((y-rows[0])/13,0,1)
        front_distance = outward*(front-coords)
        back_distance = outward*(coords-back)
        rear_hem = np.interp(coords,[max(410,back-66),back,back+68],
                             [654,657,653] if view==0 else [653,657,651])
        rear = (back_distance>=-12) & (back_distance<125)
        line = layer[y]
        alpha = np.minimum(np.clip(back_distance+.8,0,1),np.clip(width-back_distance+.3,0,1))
        alpha *= np.clip(rear_hem-y+.5,0,1)
        if width<.6:
            alpha[:] = 0
        # Stay on the fabric side of the reference arm; the first couple
        # of antialiased donor pixels include its skin.
        sample = src_back+outward*np.clip(back_distance,3,max(3,width-1.5))
        for c in range(3):
            color = np.interp(sample[rear],coords,photo[y,:,c])
            line[rear,c] = np.rint(color*mix+line[rear,c]*(1-mix))
        line[rear,3] = np.rint(255*alpha[rear]*mix + line[rear,3]*(1-mix))
        # Align a narrow band of the front panel, keeping the butterfly
        # artwork in its registered position farther from the arm.
        seam = (front_distance>=-25) & (front_distance<=32)
        weight = np.clip((32-front_distance[seam])/18,0,1)*mix
        sx = src_front-outward*np.maximum(front_distance[seam],3)
        for c in range(3):
            color = np.interp(sx,coords,photo[y,:,c])
            line[seam,c] = np.rint(color*weight+line[seam,c]*(1-weight))
        # The front hem rises toward the knot.
        front_hem = np.interp(coords,[455,480,518,550,571,594],[628,639,650,648,637,624])
        coverage = np.clip(front_distance[seam]+.7,0,1)*np.clip(front_hem[seam]-y+.5,0,1)
        line[seam,3] = np.rint(255*coverage*weight+line[seam,3]*(1-weight))


def clean_jacket_cuffs(layer, key, photo, view):
    # Only the cuffs extend below the waistband. Exclude peach-colored donor
    # fingers while preserving the red and cream/gold yarn in this band.
    r,g,b = layer[:,:,:3].astype(np.int16).transpose(2,0,1)
    skin = (r-g>23) & (g-b>10) & (g>r*.49) & (b>g*.56)
    layer[(Y>302) & skin] = 0
    layer[Y>(329 if key=='top4' else 327)] = 0
    if key=='top4':
        if view==1:
            layer[Y*2.4>765] = 0
        return
    # Trace each striped cuff and waistband on the registered photo. The
    # dark shadows cast by the cuff onto the donor's wrist are outside it.
    rows = Y*2.4
    cols = X*2.4 + 128
    if view == 0:
        cuffs = [[(492,715),(546,722),(539,771),(535,777),(484,764),(482,759)]]
        hem = np.interp(cols,[436,477,539,597,651],[728,728,723,720,712])
    elif view == 2:
        cuffs = [[(500,713),(562,712),(567,755),(565,760),(510,775),(506,774)]]
        hem = np.interp(cols,[407,466,508,561,619],[711,717,717,726,729])
    else:
        cuffs = [[(297,723),(349,723),(346,744),(347,759),(339,767),(303,768),(298,761)],
                 [(676,723),(727,721),(729,758),(725,767),(682,767),(678,761)]]
        hem = np.interp(cols,[348,394,510,614,664],[709,712,717,713,708])
    cuff = np.zeros(layer.shape[:2], np.uint8)
    for polygon in cuffs:
        cv2.fillPoly(cuff,[np.int32(polygon)],255,lineType=cv2.LINE_AA)
    # Keep the actual textile on the intact sleeve above the traced wrist.
    if view==1:
        hem = np.where((cols<355)|(cols>669),723,hem)
    layer[(rows>hem) & (cuff==0)] = 0
    within = cuff>0
    layer[within,:3] = photo[within]
    layer[within,3] = cuff[within]


def restore_gold_back(layer, photo, base):
    # The donor hair hangs below the fixed model's. Carry the gold fabric
    # behind the fixed foreground hair without copying donor curls or skin.
    # The donor locks and their shadows cross only the gold back panel.
    # Reconstruct the entire obscured area continuously so no outlines of
    # the donor's longer hair show beyond the fixed foreground hairstyle.
    left,top,right,bottom = 378,254,640,508
    crop = photo[top:bottom,left:right].copy()
    mask = np.zeros(crop.shape[:2],np.uint8)
    boundary = [(407,256),(608,256),(618,297),(615,339),(602,385),
                (585,427),(563,466),(548,486),(500,490),(472,483),
                (446,459),(425,430),(408,392),(395,354),(390,316)]
    cv2.fillPoly(mask,[np.int32(boundary)-[left,top]],255)
    # The crop's upper edge is hair, so pad it with adjacent gold fabric
    # before interpolating from the unobstructed edges of the panel.
    small = cv2.resize(crop,None,fx=.4,fy=.4,interpolation=cv2.INTER_AREA)
    holes = cv2.resize(mask,(small.shape[1],small.shape[0]),interpolation=cv2.INTER_NEAREST)
    small[:3] = [233,161,25]
    holes[:3] = 0
    fill = cv2.resize(cv2.inpaint(small,holes,6,cv2.INPAINT_NS), (crop.shape[1],crop.shape[0]))
    mix = cv2.GaussianBlur(mask,(0,0),3).astype(np.float32)/255
    section = layer[top:bottom,left:right]
    active = (mix>.005) & (base[top:bottom,left:right,3]>240)
    section[active,:3] = np.uint8(fill[active]*mix[active,None]+crop[active]*(1-mix[active,None]))
    section[active,3] = 255


def shoulder_foundation(photo, base, clothing):
    """Replace the short visible white base straps with the source's bare shoulder."""
    r, g, b = base[:,:,:3].astype(np.int16).transpose(2,0,1)
    source_r, source_g, source_b = photo.astype(np.int16).transpose(2,0,1)
    source_skin = (source_r-source_g>30) & (source_g-source_b>11)
    warm_border = cv2.dilate(np.uint8(source_skin),np.ones((13,13),np.uint8))>0
    neutral = (r>157) & (r-b<19) & (g-b<14)
    strap = (Y>106) & (Y<169) & (base[:,:,3]>190) & neutral & (clothing[:,:,3]<220)
    strap &= warm_border
    distance, labels = cv2.distanceTransformWithLabels(
        np.uint8(~source_skin),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    strap &= distance < 14
    layer = np.zeros_like(clothing)
    layer[strap,:3] = photo[source_skin][labels[strap]-1]
    layer[:,:,3] = cv2.GaussianBlur(np.uint8(strap)*255,(3,3),.6)
    return Image.fromarray(layer)


def stage(key, input_path, output):
    source = Image.open(input_path).convert('RGB')
    panel_width = source.width // 3
    plates = {}
    for view, angle in enumerate(ANGLES):
        base = Image.open(BOARDS/f'base-{angle:03}.webp').convert('RGBA')
        panel = source.crop((view*panel_width,0,(view+1)*panel_width,source.height))
        base_pixels=np.asarray(base)
        appearance, foreground, background, valid = register_photo(np.asarray(panel),base_pixels)
        if key == 'top8' and angle == 180:
            pixels=register_gingham_back(base_pixels)
        else:
            pixels=make_layer(key,appearance,foreground,background,valid,base_pixels,view)
        image = Image.fromarray(pixels)
        Image.fromarray(appearance).resize((400,600)).save(output/f'{key}-{angle:03}-aligned.jpg',quality=93)
        rect = image.getbbox()
        if rect is None or rect[3]-rect[1] < 140:
            raise ValueError(f'{key} {angle}° missing clothing pixels')
        filename = f'{key}-{angle:03}.webp'
        cropped = image.crop(rect)
        cropped.save(output/filename,lossless=True,method=6)
        plates[str(angle)] = {'file':'reviewed/'+filename, 'rect':[*rect[:2],*cropped.size]}
        preview=Image.new('RGBA',base.size,(230,227,222,255))
        preview.alpha_composite(base)
        if key == 'dress11':
            bare = shoulder_foundation(appearance,base_pixels,pixels)
            neck_bounds = bare.getbbox()
            if neck_bounds:
                neck_file = f'{key}-shoulder-{angle:03}.webp'
                bare.crop(neck_bounds).save(output/neck_file,lossless=True,method=6)
                plates[str(angle)] = [
                    {'file':'reviewed/'+neck_file,'slot':'under-top',
                     'rect':[*neck_bounds[:2],neck_bounds[2]-neck_bounds[0],neck_bounds[3]-neck_bounds[1]]},
                    plates[str(angle)],
                ]
                preview.alpha_composite(bare)
        preview.alpha_composite(image)
        preview.thumbnail((400,600))
        preview.convert('RGB').save(output/f'{key}-{angle:03}-check.jpg',quality=94)
    return plates


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output',type=Path)
    parser.add_argument('keys',nargs='+',choices=tuple(ITEMS))
    parser.add_argument('--drafts',type=Path)
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    for key in args.keys:
        filename = 'top1-contrast-worn.webp' if key == 'top1' else key+'-worn.webp'
        source=args.drafts/(key+'-gen.webp') if args.drafts else SOURCES/filename
        plates=stage(key,source,args.output)
        (args.output/f'{key}.json').write_text(json.dumps(plates,indent=2)+'\n',encoding='utf-8')
