import json, sys, numpy as np
from PIL import Image, ImageDraw
T=sys.argv[1]
a,b=[Image.open(f'{T}/braids/{n}.png').convert('RGB') for n in ('before','after')]
w=Image.new('RGB',(1460,550),'#222'); w.paste(a,(0,50)); w.paste(b,(740,50))
d=ImageDraw.Draw(w); d.text((20,10),'BEFORE',fill='white',font_size=30); d.text((760,10),'AFTER',fill='white',font_size=30); w.save(f'{T}/braids/before-after.png')
S1={'rows':[(45,221),(254,480),(518,739),(768,988)],'c':[[(20,249),(272,501),(527,753),(780,1006)],[(26,255),(272,502),(535,751),(788,992)],[(43,214),(300,469),(554,744),(807,992)],[(17,246),(273,500),(551,709),(758,1005)]]}
P={'rows':[(55,323),(351,654),(694,965)],'c':[[(28,329),(368,669),(706,1007)],[(27,337),(376,661),(693,1004)],[(104,254),(424,603),(777,949)]]}
N1=[[None]*4,[None,None,'back','wave'],['sit','sitShut','munch','munchShut'],['nap',None,'petted','leap']]
NP=[['head','headShut','headOpen'],['body','tail','tailLevel'],['foreleg','hindleg','forelegBent']]
items={}
for f,L,N in (('sheet1.png',S1,N1),('parts1.png',P,NP)):
    im=np.array(Image.open(f).convert('RGBA')).astype(np.float32); im[...,:3]*=im[...,3:]/255
    for r,(y0,y1) in enumerate(L['rows']):
        for c,(x0,x1) in enumerate(L['c'][r]):
            n=N[r][c]
            if not n: continue
            t=im[max(0,y0-3):y1+3,max(0,x0-3):x1+3]
            ys,xs=np.where(t[...,3]>12); t=t[ys.min():ys.max()+1,xs.min():xs.max()+1]
            if t[...,3].max()<200: raise SystemExit(n)
            items[n]=t
def scale(t,k):
    h,w=t.shape[:2]; W,H=max(1,round(w*k)),max(1,round(h*k))
    return np.stack([np.array(Image.fromarray(t[...,i]).resize((W,H),Image.LANCZOS)) for i in range(4)],-1)
out={}; x=y=2; rowh=0; W=1024; pos={}
for n,t in sorted(items.items(),key=lambda q:-q[1].shape[0]):
    h,w=t.shape[:2]
    if x+w+2>W: x=2; y+=rowh+4; rowh=0
    pos[n]=(x,y,w,h); x+=w+4; rowh=max(rowh,h)
H=y+rowh+2; A=np.zeros((H,W,4),np.float32)
for n,(x,y,w,h) in pos.items(): A[y:y+h,x:x+w]=items[n]
al=A[...,3:]; rgb=np.where(al>0,A[...,:3]*255/np.maximum(al,1),0)
im=Image.fromarray(np.concatenate([rgb,al],-1).clip(0,255).astype(np.uint8),'RGBA')
im.save('redpanda.png'); im.save('redpanda.webp',quality=90,method=6,exact=False)
json.dump({'size':[W,H],'box':pos},open('redpanda.json','w'),indent=1)
bg=Image.new('RGBA',im.size,(90,170,90,255)); bg.alpha_composite(im); bg.save('atlas-view.png'); print(W,H,pos)
