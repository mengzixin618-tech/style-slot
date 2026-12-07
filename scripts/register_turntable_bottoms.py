"""Extract reviewed bottom garments from the three registered on-model views."""

import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

try:
    from .register_turntable_review import ANGLES, BOARDS, SOURCES, X, Y, fill_foundation, warp
except ImportError:
    from register_turntable_review import ANGLES, BOARDS, SOURCES, X, Y, fill_foundation, warp


# Contours follow the 320 × 640 reference portraits in 90°, 180°, 270° order.
CONTOURS = {
    'bottom1': (
        [(130,246),(148,240),(191,241),(195,259),(207,283),(217,327),(228,344),
         (224,350),(201,349),(170,348),(149,353),(116,350),(113,346),
         (121,329),(119,303),(122,279),(126,263)],
        [(108,242),(205,241),(208,252),(222,277),(232,307),(238,342),
         (232,348),(206,352),(173,354),(159,350),(140,355),(110,352),
         (84,346),(84,330),(91,298),(102,275)],
        [(138,242),(194,240),(201,246),(200,269),(208,296),(206,322),
         (213,344),(211,348),(186,348),(163,351),(137,352),(106,348),
         (99,344),(107,327),(110,301),(116,279),(127,253)],
    ),
    'bottom2': (
        [(124,250),(136,245),(189,240),(197,250),(211,278),(216,304),(216,323),
         (206,345),(201,370),(201,432),(198,477),(199,532),(202,596),
         (142,599),(142,568),(141,515),(137,455),(134,405),(129,372),
         (127,351),(128,331),(124,304),(122,273)],
        [(104,242),(205,241),(210,256),(219,280),(226,309),(228,338),(225,376),
         (220,429),(222,470),(221,515),(221,558),(223,596),(174,598),
         (170,567),(169,519),(165,477),(164,432),(162,383),(158,348),
         (151,365),(149,399),(150,445),(148,494),(146,553),(147,597),
         (98,600),(98,556),(100,505),(100,457),(97,423),(94,373),
         (93,341),(94,305),(98,277)],
        [(139,243),(191,240),(198,248),(199,264),(200,290),(196,310),
         (190,333),(194,364),(191,395),(180,444),(175,479),(174,520),
         (176,565),(179,599),(117,600),(115,565),(116,530),(113,489),
         (116,450),(121,415),(119,392),(118,360),(116,342),(116,311),
         (117,286),(124,270),(135,251)],
    ),
    'bottom6': (
        [(126,247),(153,243),(193,241),(197,258),(206,277),(214,302),
         (213,327),(204,358),(203,402),(208,465),(210,518),(212,600),
         (140,602),(140,563),(139,506),(137,464),(136,417),(131,370),
         (130,335),(127,316),(124,284)],
        [(110,240),(206,240),(210,256),(221,284),(229,315),(229,347),
         (228,390),(230,446),(232,513),(235,602),(169,604),(168,551),
         (163,473),(161,402),(160,353),(156,349),(154,379),(152,428),
         (150,490),(149,551),(149,604),(82,604),(84,551),(85,492),
         (90,424),(91,375),(91,336),(93,307),(100,277)],
        [(140,242),(192,242),(201,250),(203,282),(200,314),(196,347),
         (192,388),(190,450),(187,511),(183,601),(109,602),(111,548),
         (112,493),(114,442),(115,394),(114,348),(111,315),(114,292),
         (123,271),(133,253)],
    ),
    'bottom11': (
        [(130,248),(157,245),(190,245),(199,251),(209,274),(216,298),
         (224,322),(239,356),(231,360),(206,362),(178,359),(157,365),
         (133,364),(107,363),(103,359),(109,342),(117,315),(124,287)],
        [(108,245),(208,245),(212,253),(221,278),(231,311),(242,347),
         (237,354),(215,358),(193,362),(171,365),(153,365),(130,363),
         (102,357),(83,354),(80,348),(87,324),(92,293),(100,264)],
        [(132,247),(154,247),(197,252),(198,276),(202,300),(207,327),
         (215,357),(211,363),(184,365),(159,362),(137,365),(109,362),
         (83,356),(88,342),(98,321),(110,290),(124,262)],
    ),
    'bottom12': (
        [(125,254),(193,250),(198,262),(207,276),(216,306),(232,359),
         (225,365),(195,369),(167,366),(145,370),(121,368),(110,365),
         (113,342),(119,308),(122,281),(120,267)],
        [(113,248),(212,249),(216,258),(225,290),(232,315),(240,356),
         (235,365),(207,365),(159,366),(115,364),(89,366),(83,360),
         (85,338),(93,306),(102,274)],
        [(133,251),(197,251),(198,266),(207,303),(209,325),(215,364),
         (190,368),(164,370),(135,370),(115,365),(94,359),(100,341),
         (106,315),(116,288),(125,268)],
    ),
    'bottom14': (
        [(128,249),(148,243),(181,240),(195,243),(199,257),(209,281),
         (216,308),(218,325),(211,343),(203,364),(202,397),(201,444),
         (201,487),(205,523),(202,559),(201,584),(168,586),(166,554),
         (164,513),(159,474),(151,440),(143,407),(134,372),(131,347),
         (130,326),(129,298),(125,271)],
        [(111,239),(203,238),(207,248),(218,270),(225,295),(228,325),
         (226,362),(218,397),(213,426),(214,457),(220,496),(219,533),
         (212,558),(207,586),(181,588),(178,555),(176,529),(174,490),
         (173,456),(170,428),(165,391),(164,363),(161,339),(160,331),
         (156,353),(152,386),(152,413),(147,442),(146,473),(145,509),
         (143,543),(139,566),(137,587),(110,587),(105,555),(101,526),
         (100,497),(104,462),(107,434),(106,400),(101,368),(98,337),
         (98,309),(100,278)],
        [(136,244),(168,242),(194,240),(200,247),(201,266),(200,293),
         (193,319),(189,348),(188,376),(186,405),(178,442),(170,472),
         (165,503),(162,535),(161,562),(161,585),(130,587),(125,560),
         (122,531),(120,504),(118,476),(120,449),(123,413),(124,383),
         (123,358),(119,337),(114,315),(111,296),(116,274),(124,254)],
    ),
    'bottom15': (
        [(130,266),(150,263),(178,253),(192,255),(199,268),(206,286),
         (211,309),(213,326),(216,339),(203,342),(183,342),(159,340),
         (133,342),(132,332),(128,314),(126,286)],
        [(109,256),(209,254),(213,266),(222,289),(226,309),(231,338),
         (217,343),(186,344),(158,342),(118,344),(87,341),(85,334),
         (92,301),(99,279)],
        [(133,254),(151,254),(178,259),(195,263),(200,279),(200,305),
         (196,324),(195,339),(178,341),(153,343),(137,341),(116,342),
         (113,335),(115,315),(115,293),(120,274)],
    ),
}

# Trace the hands separately from adjacent skin at the hip and upper thigh.
# Each point corresponds to an existing fixed-model contour in the 320 × 640 crop.
HAND_POLYGONS = (
    [(165,225),(192,225),(189,249),(186,264),(182,280),(178,292),
     (174,305),(170,319),(170,331),(170,344),(169,356),(166,366),
     (163,369),(160,373),(154,377),(150,376),(147,374),(143,372),
     (140,370),(137,367),(135,361),(134,350),(135,341),(139,336),
     (144,329),(148,320),(151,310),(154,300),(157,290),(159,277),
     (161,265),(163,251)],
    [(62,226),(108,226),(106,239),(102,252),(98,268),(94,281),
     (91,290),(88,300),(86,311),(89,319),(92,325),(91,335),
     (91,353),(87,354),(90,365),(88,369),(79,369),(62,352)],
    [(134,225),(165,225),(167,245),(168,259),(169,273),(171,286),
     (174,300),(177,312),(179,321),(182,329),(185,335),(187,343),
     (188,351),(186,360),(182,366),(179,370),(173,373),(168,376),
     (164,375),(162,371),(160,369),(157,365),(155,359),(155,342),
     (156,333),(158,324),(158,316),(156,309),(153,300),(150,291),
     (147,282),(145,274),(142,267),(140,251)],
)
BACK_RIGHT_HAND = [(211,226),(254,226),(259,351),(243,368),(230,370),
                   (227,364),(231,355),(229,352),(228,341),(228,325),
                   (230,319),(233,312),(233,302),(231,295),(229,286),
                   (226,277),(223,268),(221,257),(217,244)]
LONG = {'bottom2', 'bottom6', 'bottom14'}


def polygon(points, shape, scale):
    mask = np.zeros(shape, np.uint8)
    vertices = np.rint(np.asarray(points) * scale).astype(np.int32)
    cv2.fillPoly(mask, [vertices], 1)
    return mask > 0


def hand_zone(view, shape, scale, offset=0):
    def place(points):
        return polygon([(x + offset, y) for x, y in points], shape, scale)

    zone = place(HAND_POLYGONS[view])
    if view == 1:
        zone |= place(BACK_RIGHT_HAND)
    return zone


def visible_skin(rgb):
    r, g, b = rgb[:, :, :3].astype(np.int16).transpose(2, 0, 1)
    return (r-g > 19) & (g-b > 10) & (r-b > 34)


def fabric_alpha(key, photo, view):
    scale = photo.shape[1] / 320
    outline = polygon(CONTOURS[key][view], photo.shape[:2], scale)
    r, g, b = photo.astype(np.int16).transpose(2, 0, 1)
    if key != 'bottom2':
        if key == 'bottom1':
            field = (r < 184) & (np.abs(r-g) < 22)
            kernel = (11, 11)
        elif key == 'bottom12':
            field = (r < 136) & (g < 126) & (b < 132)
            kernel = (5, 5)
        elif key == 'bottom6':
            field = (r < 202) & (b >= r-2) & (g >= r-5)
            kernel = (15, 15)
        elif key == 'bottom11':
            field = (b > 154) & (b >= r-2) & (b > g+1)
            kernel = (11, 11)
        elif key == 'bottom14':
            field = (r < 114) & (b > r+5) & (g >= r)
            kernel = (7, 7)
        else:
            field = (r > 148) | ((g > r+6) & (b > r-12))
            kernel = (5, 5)
        closed = cv2.morphologyEx(np.uint8(field & outline), cv2.MORPH_CLOSE,
                                  cv2.getStructuringElement(cv2.MORPH_ELLIPSE, kernel)) > 0
        if key in {'bottom6', 'bottom14'}:
            # Retain embroidery, rivets and decorative stitching inside the contour.
            interior = cv2.erode(np.uint8(outline), np.ones((11, 11), np.uint8)) > 0
            closed |= interior
        outline &= closed
    hand = hand_zone(view, photo.shape[:2], scale)
    outline &= ~(hand & visible_skin(photo))
    return cv2.GaussianBlur(np.uint8(outline) * 255, (3, 3), .55)


def recover_pleated_waist(layer, base, view, hand):
    if view == 0:
        lead = np.interp(X, [130, 135, 150, 165], [261, 259, 255, 253])
        layer[(X < 165) & (Y < lead)] = 0
        waist = np.interp(X, [184, 192, 198], [255, 252.5, 258])
        section = (X >= 184) & (X < 197)
        near_hand = (X > 125) & (X < 177)
    elif view == 2:
        waist = np.interp(X, [169, 182, 190, 198], [254.5, 257.5, 260, 267])
        section = (X >= 178) & (X < 198)
        near_hand = (X > 144) & (X < 195)
    else:
        return
    fabric = layer[:, :, 3] > 226
    distance, labels = cv2.distanceTransformWithLabels(
        np.uint8(~fabric), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    # Join the waistband to the model's waist contour at the side seam.
    seam = section & (Y >= waist) & (Y < 278) & (distance < 40)
    near_hem = near_hand & (Y > 325) & (Y < 357) & (distance < 26)
    repairs = (seam | near_hem) & (base[:, :, 3] > 175) & ~hand & ~fabric
    layer[repairs] = layer[fabric][labels[repairs] - 1]
    layer[:, :, 3][repairs] = np.minimum(layer[:, :, 3][repairs], base[:, :, 3][repairs])


def separate_dark_bottom(layer, base, key, view):
    """Discard donor studio at the rim; carry real fabric over the fixed base."""
    r,g,b = layer[:,:,:3].astype(np.int16).transpose(2,0,1)
    alpha = layer[:,:,3]
    if key=='bottom14':
        fabric = (r<122)&(b>=r+4)&(g>=r-2)
        pale = (r>111)&(b-r<16)
        pale |= (r>155)
    elif key=='bottom12':
        fabric = (r<70)&(g<70)&(b<73)
        pale = np.maximum.reduce((r,g,b))>84
    else:
        return
    fabric &= alpha>190
    distance, labels = cv2.distanceTransformWithLabels(np.uint8(~fabric),cv2.DIST_L2,5,
                                                        labelType=cv2.DIST_LABEL_PIXEL)
    # Keep rivets, stitching and the flower on the skirt. Only alter pale
    # colours that have a connected path to the exterior through non-fabric.
    _, ids = cv2.connectedComponents(np.uint8(~fabric))
    outside = np.isin(ids,np.unique(ids[alpha==0]))
    repair = outside & pale & (alpha>0)
    if not np.any(repair):
        return
    foreground = layer[fabric,:3][labels[repair]-1].astype(float)
    donor = layer[repair,:3].astype(float)
    studio = np.array([231.,227.,224.])
    span = studio-foreground
    opacity = np.clip(np.sum((studio-donor)*span,axis=1)/np.sum(span*span,axis=1),0,1)
    opacity *= np.clip(2.25-distance[repair],0,1)
    # Preserve coverage where the neutral shorts or a leg sit below the
    # denim. Between the legs and outside the body only the real hem remains.
    fixed = base[repair,3]/255.
    opacity = np.maximum(opacity,fixed)
    layer[repair,:3] = foreground
    layer[repair,3] = np.rint(alpha[repair]*opacity)
    if key=='bottom12' and view==0:
        # The right hip of the fixed shorts has a rectangular tab. Run the
        # skirt's outer seam smoothly around it with the photographed fabric.
        xs = np.arange(layer.shape[1])
        rows = [616,628,644,661,677,692,704,714,721,732,751,773,796,815]
        edges = [596,602,612,623,633,641,646,649,651,653,655,657,662,667]
        for y in range(rows[0],rows[-1]+1):
            source = np.flatnonzero(fabric[y])
            if not source.size:
                continue
            edge = np.interp(y,rows,edges)
            depth = edge-xs
            use = (depth>=-8)&(depth<31)
            mix = np.clip((31-depth[use])/17,0,1)*min(1,(y-616)/10,(815-y)/12)
            sx = source[-1]-np.clip(depth[use],2,33)
            for c in range(3):
                color = np.interp(sx,xs,layer[y,:,c])
                layer[y,use,c] = np.rint(color*mix+layer[y,use,c]*(1-mix))
            layer[y,use,3] = np.rint(255*np.clip(depth[use]+.65,0,1)*mix+alpha[y,use]*(1-mix))


def recover_edges(layer, base, key, view):
    hand = hand_zone(view, base.shape[:2], 2.4, offset=128/2.4)
    hand &= visible_skin(base) & (base[:, :, 3] > 130)
    fill_foundation(layer, base, (Y > 249) & (Y < 339) & ~hand, 32 if key == 'bottom11' else 21)
    if key == 'bottom11':
        recover_pleated_waist(layer, base, view, hand)
    if key in LONG:
        fabric = layer[:, :, 3] > 226
        distance, labels = cv2.distanceTransformWithLabels(
            np.uint8(~fabric), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        # Cover only skin immediately beside the trouser contour and above the
        # natural hem. Transparent space between the legs remains transparent.
        hem = 581 if key == 'bottom14' else 590
        pants_zone = (Y > 273) & (Y < hem) & (base[:, :, 3] > 160)
        exposed = pants_zone & ~hand & ~fabric & (distance < 52)
        layer[exposed] = layer[fabric][labels[exposed] - 1]
        layer[:, :, 3][exposed] = np.minimum(layer[:, :, 3][exposed], base[:, :, 3][exposed])
    preserve = cv2.GaussianBlur(np.uint8(hand) * 255, (3, 3), .55)
    layer[:, :, 3] = np.minimum(layer[:, :, 3], 255-preserve)
    separate_dark_bottom(layer, base, key, view)
    return layer


def register(key, output):
    source = Image.open(SOURCES / f'{key}-worn.webp').convert('RGB')
    frame_width = source.width // 3
    frames = {}
    for view, angle in enumerate(ANGLES):
        base = Image.open(BOARDS / f'base-{angle:03}.webp').convert('RGBA')
        box = (view * frame_width, 0, (view + 1) * frame_width, source.height)
        photo = np.asarray(source.crop(box).resize((640, 1280), Image.Resampling.LANCZOS))
        alpha = fabric_alpha(key, photo, view)
        aligned = warp(photo, alpha, [0, 639], [0, 639], [0, 0])
        layer = Image.fromarray(recover_edges(aligned, np.asarray(base), key, view))
        bounds = layer.getbbox()
        if not bounds:
            raise ValueError(f'{key} at {angle}° has an empty garment')
        filename = f'{key}-{angle:03}.webp'
        crop = layer.crop(bounds)
        crop.save(output / filename, lossless=True, method=6)
        composite = Image.new('RGBA', base.size, (230, 227, 222, 255))
        composite.alpha_composite(base)
        composite.alpha_composite(layer)
        composite.thumbnail((400, 600), Image.Resampling.LANCZOS)
        composite.convert('RGB').save(output / f'{key}-{angle:03}-check.jpg', quality=94)
        frames[str(angle)] = {'file': f'reviewed/{filename}', 'rect': [*bounds[:2], *crop.size]}
    (output / f'{key}.json').write_text(json.dumps(frames, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('items', nargs='+', choices=CONTOURS)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    for product in args.items:
        register(product, args.output)
