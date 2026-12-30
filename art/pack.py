# Cuts the drawn sheets of this folder into atlases: public/art/<sheet>.webp + public/art/map.js. python3 art/pack.py [out dir]; needs pillow, numpy, scipy.
import numpy as np, pathlib, json, sys
from PIL import Image
import scipy.ndimage as nd
from concurrent.futures import ProcessPoolExecutor
D=pathlib.Path(__file__).resolve().parent; OUT=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else D.parent/'public/art'; OUT.mkdir(parents=True,exist_ok=True)
S={ # name: (cols, rows, max side px, names)
 'farm1':(3,2,300,'- tree haystack scarecrow rock sunflower'),
 'farm2':(3,2,300,'blossom bush pine well barn house'),
 'autumn':(3,2,300,'redTree toadstool leafPile windmill sails greenTree'),
 'winter':(3,2,300,'snowman snowPine iceBlock giftSled igloo snowHouse'),
 'candy':(3,2,300,'snowRock rink castle lollipop mushroom cupcake'),
 'magic2':(3,2,300,'goldTree crystal hauntedHouse meteor dome cone'),
 'spooky1':(3,2,300,'pumpkin deadTree grave skeleton zombie cauldron'),
 'sea':(3,2,300,'coral clam anchor chest kelp wreck'),
 'dino':(3,2,300,'fern dinoEgg palm bigBone bronto nest'),
 'tech':(3,2,300,'robot antenna battery factory dish rocket'),
 'move1':(3,2,300,'cow1 fox1 penguin1 cow2 fox2 penguin2'),
 'move2':(3,2,300,'unicorn1 dino1 crab1 unicorn2 dino2 crab2'),
 'move3':(3,2,300,'ghost saucer rover glowCrystal alienMushroom mossRock'),
 'fly1':(4,3,190,'swallow1 swallow2 balloon butterfly bat1 bat2 witch drone finch1 finch2 sleigh shuttle'),
 'fly2':(4,3,190,'fish1 fish2 jelly turtle ptero1 ptero2 dragonfly fairy comet magnet shield starFace'),
 'pets':(3,3,300,'hamster0 hamster1 hamster2 kitten0 kitten1 kitten2 chick0 chick1 chick2'),
}
PAD=8
def magenta(i,lim=34,q=.85):
    a=np.asarray(i.convert('RGB')).astype(float); r,g,b=a[...,0],a[...,1],a[...,2]; m=np.minimum(r,b)-g; bal=1-np.clip(np.abs(r-b)/90,0,1); k=np.clip((m*bal-25)/150,0,1); al=1-k; al[al<.12]=0; al[al>.9]=1
    near=nd.binary_dilation(al<.5,iterations=3); sp=np.clip(m,0,None)*near; r=np.where(near,r-sp*.9,r); b=np.where(near,b-sp*.9,b)
    return np.dstack([r,g,b,al*255]).clip(0,255).astype('uint8')
def one(name):
    c,r,mx,names=S[name]; names=names.split(); a=magenta(Image.open(D/f'{name}.webp')); h,w=a.shape[:2]
    # anything holding on to the outer background is a hole or a thing; small specks go
    lab,n=nd.label(nd.binary_dilation(a[...,3]>40,iterations=2)); box={}; msg=[]
    for i,sl in enumerate(nd.find_objects(lab),1):
        area=(lab[sl]==i).sum()
        if area<400: continue
        cy=(sl[0].start+sl[0].stop)/2; cx=(sl[1].start+sl[1].stop)/2; k=int(cy*r/h)*c+int(cx*c/w); box.setdefault(k,[]).append((i,area))
    cuts={}
    for k,nm in enumerate(names):
        if nm=='-': continue
        ids=[i for i,_ in box.get(k,[])]
        if not ids: msg.append(f'{name}: EMPTY {nm}'); continue
        if len(ids)>1: msg.append(f'{name}: {nm} has {len(ids)} parts')
        m=np.isin(lab,ids); b=a.copy(); b[~m]=0; ys,xs=np.where(b[...,3]>40)
        if (ys.max()-ys.min())>1.25*h/r or (xs.max()-xs.min())>1.25*w/c: msg.append(f'{name}: {nm} is glued to a neighbour')
        im=Image.fromarray(b[ys.min():ys.max()+1,xs.min():xs.max()+1]); f=mx/(max(w/c,h/r)*.9)
        if nm=='sails':   # turns about its middle: the box is square about the hub
            pass
        # premultiplied resize
        p=np.asarray(im).astype(float); p[...,:3]*=p[...,3:]/255; sz=(max(1,round(im.width*f)),max(1,round(im.height*f)))
        q=np.dstack([np.asarray(Image.fromarray(p[...,j].astype('float32')).resize(sz,Image.LANCZOS)) for j in range(4)]); al=np.clip(q[...,3:],0,255)
        q=np.dstack([np.clip(q[...,:3]*255/np.maximum(al,1),0,255),al]).astype('uint8'); cuts[nm]=Image.fromarray(q)
    W=(mx+PAD*2)*c; x=y=rowh=0; pos={}
    for nm,im in sorted(cuts.items(),key=lambda t:-t[1].height):
        if x+im.width+PAD*2>W: x=0; y+=rowh; rowh=0
        pos[nm]=(x+PAD,y+PAD,im.width,im.height); x+=im.width+PAD*2; rowh=max(rowh,im.height+PAD*2)
    o=Image.new('RGBA',(W,y+rowh))
    for nm,im in cuts.items(): o.paste(im,pos[nm][:2])
    o.save(OUT/f'{name}.webp',quality=82,alpha_quality=90,method=6)
    return name,o.size,pos,msg,(OUT/f'{name}.webp').stat().st_size
if __name__=='__main__':
    lost=[n for n in S if not (D/f'{n}.webp').exists()]; tot=0
    if lost: sys.exit(f'no sheets: {lost}')
    with ProcessPoolExecutor(3) as ex: R=list(ex.map(one,S))
    t='// Made from the drawn sheets, not by hand: where each cut-out lies in its sheet (x, y, width, height).\nexport const SHEETS = {\n'
    for name,size,pos,msg,b in R:
        tot+=b; print(name,size,b//1024,'KB',*msg)
        t+=f"  {name}: {{ "+', '.join(f'{k}: [{", ".join(map(str,v))}]' for k,v in pos.items())+' },\n'
    (OUT/'map.js').write_text(t+'};\n'); print(tot//1024,'KB')
