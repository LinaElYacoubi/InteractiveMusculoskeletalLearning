import json, struct
from pathlib import Path

def restore_glb_extras(glb_path, sidecar_path):
    glb_path=Path(glb_path); metadata=json.loads(Path(sidecar_path).read_text(encoding="utf-8"))
    raw=glb_path.read_bytes(); magic,version,_=struct.unpack_from("<4sII",raw,0)
    if magic!=b"glTF" or version!=2: raise RuntimeError("Unsupported GLB header")
    chunks=[]; pos=12; doc=None
    while pos<len(raw):
        length,kind=struct.unpack_from("<II",raw,pos); pos+=8; chunk=raw[pos:pos+length]; pos+=length
        if kind==0x4E4F534A: doc=json.loads(chunk.decode("utf-8"))
        else: chunks.append((kind,chunk))
    if doc is None: raise RuntimeError("GLB JSON chunk is missing")
    extras=metadata["nodes"]; restored=0; missing=[]
    for node in doc.get("nodes",[]):
        name=node.get("name")
        if name in extras: node["extras"]=extras[name]; restored+=1
        else: missing.append(name)
    if missing: raise RuntimeError(f"Could not restore extras for {len(missing)} nodes: {missing[:5]}")
    if metadata.get("assetExtras") is not None: doc.setdefault("asset",{})["extras"]=metadata["assetExtras"]
    if metadata.get("rootExtras") is not None: doc["extras"]=metadata["rootExtras"]
    encoded=json.dumps(doc,separators=(",",":"),ensure_ascii=False).encode("utf-8")
    encoded+=b" "*((-len(encoded))%4)
    outchunks=[(0x4E4F534A,encoded),*chunks]
    total=12+sum(8+len(chunk) for _,chunk in outchunks)
    out=bytearray(struct.pack("<4sII",b"glTF",2,total))
    for kind,chunk in outchunks: out.extend(struct.pack("<II",len(chunk),kind)); out.extend(chunk)
    tmp=glb_path.with_suffix(glb_path.suffix+".tmp"); tmp.write_bytes(out); tmp.replace(glb_path)
    return restored
