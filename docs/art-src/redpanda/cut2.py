# Cuts the two Figma sheets and the standing sheet into redpanda.png and redpanda.json. Run in this folder.
import json, numpy as np
from PIL import Image
S1={'rows':[(45,221),(254,480),(518,739),(768,988)],'c':[[(20,249),(272,501),(527,753),(780,1006)],[(26,255),(272,502),(535,751),(788,992)],[(43,214),(300,469),(554,744),(807,992)],[(17,246),(273,500),(551,709),(758,1005)]]}
P={'rows':[(55,323),(351,654),(694,965)],'c':[[(28,329),(368,669),(706,1007)],[(27,337),(376,661),(693,1004)],[(104,254),(424,603),(777,949)]]}
N1=[[None]*4,[None,None,'back',None],['sit','sitShut','munch','munchShut'],['nap',None,'petted','leap']]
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
# Standing up: halfway, then three of the full stance, in 512 cells.
im=np.array(Image.open('stand1.png').convert('RGBA')).astype(np.float32); im[...,:3]*=im[...,3:]/255
def cell(i): r,c=divmod(i,2); return im[r*512:r*512+512,c*512:c*512+512]
def trim(t): ys,xs=np.where(t[...,3]>12); return t[ys.min():ys.max()+1,xs.min():xs.max()+1]
items['rise']=scale(trim(cell(0)),0.6)
# The full stances are cut to one box about their feet, so a blink does not shift them.
rears=[cell(i) for i in (1,2,3)]; rel=[]
for t in rears:
    ys,xs=np.where(t[...,3]>12); bot=ys.max()+1
    fx=int(round(np.where(t[bot-25:bot,:,3]>128)[1].mean()))
    rel.append((fx,bot,xs.min()-fx,ys.min()-bot,xs.max()+1-fx))
l,u,r=min(q[2] for q in rel),min(q[3] for q in rel),max(q[4] for q in rel)
for n,t,(fx,bot,*_) in zip(('rear','rearShut','rearHappy'),rears,rel):
    items[n]=scale(t[bot+u:bot,fx+l:fx+r],0.66)
    print(n,'ax',round(-l*0.66))
t=items['rise']; h=t.shape[0]
print('rise ax',round(float(np.where(t[h-15:,:,3]>128)[1].mean())))
out={}; x=y=2; rowh=0; W=1024; pos={}
for n,t in sorted(items.items(),key=lambda q:-q[1].shape[0]):
    h,w=t.shape[:2]
    if x+w+2>W: x=2; y+=rowh+4; rowh=0
    pos[n]=(x,y,w,h); x+=w+4; rowh=max(rowh,h)
H=y+rowh+2; A=np.zeros((H,W,4),np.float32)
for n,(x,y,w,h) in pos.items(): A[y:y+h,x:x+w]=items[n]
al=A[...,3:]; rgb=np.where(al>0,A[...,:3]*255/np.maximum(al,1),0)
im=Image.fromarray(np.concatenate([rgb,al],-1).clip(0,255).astype(np.uint8),'RGBA')
im.save('redpanda.png')
json.dump({'size':[W,H],'box':pos},open('redpanda.json','w'),indent=1)
