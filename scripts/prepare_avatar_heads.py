"""Keep Rocketbox's licensed skinned heads and hair while discarding unused outfit data."""
import argparse
import json
import struct
from pathlib import Path


def pack(source, output):
    data = source.read_bytes()
    manifest_length = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + manifest_length])
    binary = memoryview(data)[28 + manifest_length:]
    node_indices = [i for i, node in enumerate(doc["nodes"])
                    if "mesh" not in node or node["name"] in {"Body", "Hair"}]
    remap = {old: new for new, old in enumerate(node_indices)}
    doc["nodes"] = [doc["nodes"][i] for i in node_indices]
    for node in doc["nodes"]:
        if "children" in node:
            node["children"] = [remap[i] for i in node["children"] if i in remap]
        node.pop("weights", None)
    doc["scenes"][0]["nodes"] = [remap[i] for i in doc["scenes"][0]["nodes"]]
    for skin in doc["skins"]:
        skin["joints"] = [remap[i] for i in skin["joints"]]
        if "skeleton" in skin:
            skin["skeleton"] = remap[skin["skeleton"]]
    doc.pop("animations", None)
    selected = [node for node in doc["nodes"] if "mesh" in node]
    doc["meshes"] = [doc["meshes"][node["mesh"]] for node in selected]
    for i, node in enumerate(selected):
        node["mesh"] = i
    for mesh in doc["meshes"]:
        mesh.pop("weights", None)
        mesh.pop("extras", None)
        for part in mesh["primitives"]:
            part.pop("targets", None)
    old = {kind: doc[kind] for kind in ("materials", "textures", "images", "accessors", "bufferViews")}
    for kind in old:
        doc[kind] = []
    maps = {kind: {} for kind in old}
    packed = bytearray()

    def transfer(kind, key):
        if key in maps[kind]:
            return maps[kind][key]
        value = old[kind][key]
        if kind in ("accessors", "images"):
            value["bufferView"] = transfer("bufferViews", value["bufferView"])
        elif kind == "bufferViews":
            offset = value.get("byteOffset", 0)
            value["byteOffset"] = len(packed)
            packed.extend(binary[offset:offset + value["byteLength"]])
            packed.extend(b"\0" * (-len(packed) % 4))
        elif kind == "textures":
            for spec in [value, *value.get("extensions", {}).values()]:
                if "source" in spec:
                    spec["source"] = transfer("images", spec["source"])
        elif kind == "materials":
            for spec in (value, value.get("pbrMetallicRoughness", {})):
                for name, prop in spec.items():
                    if name.endswith("Texture"):
                        prop["index"] = transfer("textures", prop["index"])
        maps[kind][key] = len(doc[kind])
        doc[kind].append(value)
        return maps[kind][key]

    for skin in doc["skins"]:
        skin["inverseBindMatrices"] = transfer("accessors", skin["inverseBindMatrices"])
    for mesh in doc["meshes"]:
        for part in mesh["primitives"]:
            part["indices"] = transfer("accessors", part["indices"])
            part["material"] = transfer("materials", part["material"])
            part["attributes"] = {key: transfer("accessors", value) for key, value in part["attributes"].items()}
    doc["buffers"] = [{"byteLength": len(packed)}]
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    output.write_bytes(struct.pack("<4sIII4s", b"glTF", 2, 28 + len(header) + len(packed), len(header), b"JSON")
                       + header + struct.pack("<I4s", len(packed), b"BIN\0") + packed)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    pack(args.source, args.output)
