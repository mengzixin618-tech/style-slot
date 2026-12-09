"""Extract and register the generated top5 jersey on the front fitting canvas."""
from pathlib import Path
import hashlib
from PIL import Image, ImageFilter
import numpy as np
from prepare import PACK, SOURCE, TARGET, read, write

KEY = "top5"
ORIGINAL_FRONT = Path("public/assets/items/top5-d34d521e3aed26ef.png")
FRONT = Path("public/assets/items/top5-studio-front.png")
FRONT_MASTER = PACK/"designs"/KEY/"front-on-model-master.png"
X_OFFSET = 192
CROP_WIDTH = 640
CROP_HEIGHT = 800
LOCK_THROUGH = 473
# Neck, shoulder, sleeve and hem landmarks, measured on the 640 × 800 reference.
BOARD_ROWS = [0, 256, 288, 398, 436, 473, 527, 578, 623, 637, 799]
PHOTO_ROWS = [0, 255, 289, 398, 435, 473, 542, 600, 662, 677, 799]


def rgb_row(row, visible, x):
    """Sample only jersey pixels, interpolating across the donor's hair strand."""
    valid = np.flatnonzero(visible)
    return np.stack([np.interp(x, valid, row[valid, c]) for c in range(3)], axis=1)


def extract():
    original = np.asarray(Image.open(SOURCE/ORIGINAL_FRONT).convert("RGBA"))
    original_alpha = original[:CROP_HEIGHT, X_OFFSET:X_OFFSET+CROP_WIDTH, 3]
    with Image.open(FRONT_MASTER) as master:
        donor = np.asarray(master.convert("RGB").resize((CROP_WIDTH,CROP_HEIGHT),Image.Resampling.LANCZOS))
    red, green, blue = donor.astype(np.int16).transpose(2,0,1)
    yy, xx = np.mgrid[:CROP_HEIGHT,:CROP_WIDTH]
    shirt_area = (yy>=250)&(yy<683)&(xx>106)&(xx<532)
    # Skin and hair are warm; the blue jersey and the deep teal neck share a cool chroma.
    cloth = (blue-red>=10)&(green-red>=7)&shirt_area
    solid = cloth.copy()
    # Trace each contiguous hem row through shaded jersey, where a strict
    # chroma threshold can leave holes. Preserve the original alpha above it.
    for y in range(LOCK_THROUGH,CROP_HEIGHT):
        columns=np.flatnonzero(cloth[y])
        if columns.size:
            solid[y,columns[0]:columns[-1]+1]=True
    silhouette = Image.fromarray(np.uint8(solid)*255).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    silhouette = np.asarray(silhouette.filter(ImageFilter.GaussianBlur(.48)),dtype=np.float32)
    source_ys = np.interp(np.arange(CROP_HEIGHT),BOARD_ROWS,PHOTO_ROWS)
    xs = np.arange(CROP_WIDTH)
    output = np.zeros((CROP_HEIGHT,CROP_WIDTH,4), dtype=np.uint8)

    for y in range(252,639):
        photo_y = source_ys[y]
        low = int(photo_y)
        part = photo_y-low
        row = donor[low]*(1-part)+donor[low+1]*part
        valid = cloth[low]
        if np.count_nonzero(valid)<2:
            continue
        new_alpha= silhouette[low]*(1-part)+silhouette[low+1]*part
        mapped_x=xs.astype(float)
        # Local correction at the right underarm. A continuous warp keeps the
        # stitch line intact instead of stretching the whole garment scanline.
        mapped_x -= 4*np.exp(-((xs-439)/26)**2-((y-432)/34)**2)
        if LOCK_THROUGH<y<526:
            old_points=xs[original_alpha[y]>127]
            new_points=xs[new_alpha>127]
            if old_points.size and new_points.size:
                progress=(y-LOCK_THROUGH)/(526-LOCK_THROUGH)
                blend=progress*progress*(3-2*progress)
                for old_edge,new_edge in (
                    (old_points[0],new_points[0]),(old_points[-1],new_points[-1]),
                ):
                    dest_edge=old_edge*(1-blend)+new_edge*blend
                    adjustment=(new_edge-dest_edge)*np.exp(-((xs-dest_edge)/22)**2)
                    mapped_x+=adjustment
                new_alpha=np.interp(mapped_x,xs,new_alpha)
        if y<=LOCK_THROUGH:
            new_alpha=original_alpha[y]
        output[y,:,:3]=np.uint8(np.clip(np.rint(rgb_row(row,valid,mapped_x)),0,255))
        output[y,:,3]=np.uint8(np.rint(new_alpha))

    registered = np.zeros_like(original)
    registered[:CROP_HEIGHT,X_OFFSET:X_OFFSET+CROP_WIDTH] = output
    registered[registered[:,:,3]==0]=0
    assert np.array_equal(registered[:LOCK_THROUGH+1,:,3],original[:LOCK_THROUGH+1,:,3])
    assert registered[:,:,3].max()==255
    return registered


def publish():
    registered=extract()
    path=TARGET/FRONT
    Image.fromarray(registered,"RGBA").save(path,compress_level=6)
    items_path=TARGET/"public/assets/items.json"
    manifest=read(items_path)
    src="/"+FRONT.relative_to("public").as_posix()
    if manifest["items"][KEY]["src"]!=src:
        manifest["items"][KEY]["src"]=src
        write(items_path,manifest)
    old_alpha=np.asarray(Image.open(SOURCE/ORIGINAL_FRONT).convert("RGBA"))[:,:,3]
    new_alpha=registered[:,:,3]
    return dict(file=FRONT.as_posix(),angle=0,offset=[0,0],size=list(registered.shape[1::-1]),
                treatment="generated jersey extracted and registered to front model",
                width_height_match=True,alpha_equal=False,upper_alpha_equal=True,
                locked_through_row=LOCK_THROUGH,changed_alpha_pixels=int(np.count_nonzero(old_alpha!=new_alpha)),
                sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                master=FRONT_MASTER.relative_to(PACK).as_posix(),
                master_sha256=hashlib.sha256(FRONT_MASTER.read_bytes()).hexdigest())


def record_front(entry):
    verification=PACK/"preview"/"asset-verification.json"
    rows=read(verification)
    row=next(row for row in rows if row["key"]==KEY)
    row["layers"]=[entry if layer["angle"]==0 else layer for layer in row["layers"]]
    write(verification,rows)


if __name__=="__main__":
    import argparse
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--preview-layer",type=Path,help="Write an unreferenced PNG for reviewing the extraction")
    opts=cli.parse_args()
    if opts.preview_layer:
        Image.fromarray(extract(),"RGBA").save(opts.preview_layer,compress_level=6)
    else:
        entry=publish()
        record_front(entry)
        print(entry["file"])
