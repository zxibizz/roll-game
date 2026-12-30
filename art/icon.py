# Draws the four icons, cut from paper with the game's own paper.js. python3 art/icon.py [out dir]; needs pillow and playwright (chromium).
import asyncio,functools,threading,http.server,base64,io,pathlib,sys
from playwright.async_api import async_playwright
from PIL import Image
PUB=pathlib.Path(__file__).resolve().parent.parent/'public'; OUT=pathlib.Path(sys.argv[1]) if len(sys.argv)>1 else PUB/'icons'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=PUB)); threading.Thread(target=s.serve_forever,daemon=True).start()
JS='''async(small)=>{const {canvas,sheet}=await import('./paper.js');const N=1024,cv=canvas(N,N),g=cv.getContext('2d');g.scale(2,2);
const u=2.2,CREAM='#fffaf0',P=(d)=>new Path2D(d),ring=(x,y,r)=>{const p=new Path2D();p.arc(x,y,r,0,7);return p};
const S=(p,c,z,e,d)=>sheet(g,p,c,z,u,e,d);
g.fillStyle='#7fb6ef';g.fillRect(0,0,512,512);S(P('M-20 -20H540V540H-20Z'),'#7fb6ef',0);
if(!small){
S(P('M-20 96C60 50 130 60 220 96S400 130 540 66V540H-20Z'),'#a5cdf5',4);
S(ring(392,104,66),'#c3dbe4',3);S(ring(392,104,48),'#ffd98f',3);
S(P('M-20 236C80 190 170 200 260 226S420 236 540 190V540H-20Z'),'#c5e0fa',4);
const C=['#ec6f63','#f6a54f','#fbdc6a','#7cc77f','#69a9e6','#a98bd6'];
const band=(r,c,z)=>{const p=new Path2D();p.arc(150,262,r,Math.PI,0);p.lineTo(150+r-14.5,262);p.arc(150,262,r-14.5,0,Math.PI,true);p.closePath();if(z)S(p,c,z);else{g.fillStyle=c;g.fill(p)}};
{const p=new Path2D();p.arc(150,262,128,Math.PI,0);p.lineTo(228-37+0,262);p.arc(150,262,41,0,Math.PI,true);p.closePath();S(p,CREAM,4)}
C.forEach((c,i)=>band(124-i*13.2,c,0));
const cloud=(x,y,k)=>{const p=new Path2D();for(const[a,b,r]of[[-34,6,20],[-8,-10,27],[22,-2,22],[42,8,15]])p.addPath(ring(x+a*k,y+b*k,r*k));p.roundRect(x-52*k,y+2*k,108*k,24*k,12*k);
const t=canvas(1024,1024),h=t.getContext('2d');h.scale(2,2);h.fillStyle=CREAM;h.fill(p);g.save();g.shadowColor='rgba(60,70,80,.4)';g.shadowBlur=14;g.shadowOffsetY=7;g.drawImage(t,0,0,512,512);g.restore()};
cloud(96,142,1);cloud(438,222,.72);
S(P('M-20 300C70 262 150 262 250 284S430 268 540 300V540H-20Z'),'#a9c79b',5);
S(P('M-20 372C60 330 160 340 250 352S440 330 540 376V540H-20Z'),'#7fb06f',5);
}else S(P('M-20 300C100 270 300 330 540 280V540H-20Z'),'#a9c79b',5);
const road=small?'M-40 540C60 420 110 330 150 250C220 236 300 236 362 250C400 330 450 420 560 540Z':'M-14 540C60 420 236 330 262 262C268 240 250 226 240 216C262 206 300 214 322 230C400 290 420 420 540 540Z';
g.save();g.lineJoin='round';g.strokeStyle=CREAM;g.lineWidth=20;g.shadowColor='rgba(60,70,80,.45)';g.shadowBlur=26;g.shadowOffsetY=6;g.stroke(P(road));g.restore();
S(P(road),'#6fb648',0);
if(!small){g.save();g.clip(P(road));g.fillStyle='rgba(255,255,255,.1)';g.fill(P('M150 540C210 420 282 330 288 268C288 250 276 230 268 214L292 214C306 240 312 270 316 300C334 380 350 460 372 540Z'));
g.strokeStyle='rgba(255,250,240,.85)';g.lineCap='butt';for(const[d,w]of[['M150 540C210 420 282 330 288 268C288 250 276 230 268 214',7],['M372 540C350 460 334 380 316 300C312 270 306 240 292 214',7]]){g.lineWidth=w;g.setLineDash([34,26]);g.stroke(P(d))}g.restore();
const star=(x,y,r)=>{g.save();g.translate(x,y);const p=(k)=>{g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,q=(i%2?.5:1)*r*k;g.lineTo(Math.cos(a)*q,Math.sin(a)*q)}g.closePath()};g.lineJoin='round';p(1);g.save();g.shadowColor='rgba(60,70,80,.4)';g.shadowBlur=10;g.shadowOffsetY=5;g.strokeStyle=CREAM;g.lineWidth=r*.55;g.stroke();g.restore();g.strokeStyle=g.fillStyle='#f3a81f';g.lineWidth=r*.18;g.stroke();g.fill();p(.72);g.fillStyle='#ffcf45';g.fill();g.restore()};
star(291,240,11);star(299,270,16);star(300,312,23);}
const [x,y,r]=small?[256,290,186]:[262,404,82];
g.fillStyle='rgba(38,72,40,.4)';g.beginPath();g.ellipse(x,y+r*.97,r*1.12,r*.3,0,0,7);g.fill();
g.save();g.shadowColor='rgba(60,50,40,.4)';g.shadowBlur=16;g.shadowOffsetY=8;g.fillStyle=CREAM;g.fill(ring(x,y,r*1.085));g.restore();
S(ring(x,y,r),'#d24a2a',0);S(ring(x-r*.05,y-r*.07,r*.91),'#ff8a5e',1.2,.5,.5);g.fillStyle='rgba(255,255,255,.2)';g.fill(ring(x-r*.17,y-r*.2,r*.6));
g.fillStyle=CREAM;g.beginPath();g.ellipse(x-r*.36,y-r*.44,r*.2,r*.12,-.6,0,7);g.fill();
return cv.toDataURL('image/png').split(',')[1]}'''
async def main():
    async with async_playwright() as pw:
        b=await pw.chromium.launch(); p=await b.new_page(); await p.goto(f'http://127.0.0.1:{s.server_port}/version.js')
        await p.goto(f'http://127.0.0.1:{s.server_port}/healthz.none')
        im=[Image.open(io.BytesIO(base64.b64decode(await p.evaluate(JS,k)))).convert('RGB') for k in (False,True)]; await b.close()
    OUT.mkdir(parents=True,exist_ok=True)
    for n,i,z in [('icon-512',0,512),('icon-192',0,192),('apple-touch-icon',0,180),('favicon-64',1,64)]: im[i].resize((z,z),Image.LANCZOS).save(OUT/f'{n}.png',optimize=True)
asyncio.run(main())
