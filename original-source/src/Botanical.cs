using System;
using System.Drawing;
using System.Drawing.Drawing2D;

sealed partial class Ink{
    void Leaf(PointF c,float s,float a,Color color,bool vein=false){
        PointF[] shape=new PointF[16];
        float ca=M.Cos(a),sa=M.Sin(a);
        for(int i=0;i<15;i++){
            float t=(i-7)*.359f;
            float r=(i%2==1?1:.39f)*(1.04f-.055f*M.Abs(i-7));
            float x=M.Sin(t)*r*s,y=-M.Cos(t)*r*s*1.12f;
            shape[i]=Offset(c,x*ca-y*sa,x*sa+y*ca);
        }
        shape[15]=Offset(c,-sa*.257f*s,ca*.257f*s);
        Shape(color,shape);
        if(vein){
            Stroke(Tint(.47f,.38f,.25f),s*.036f,c,Offset(c,-sa*.86f*s,ca*.86f*s));
            for(int j=1;j<=13;j+=2)Stroke(Tint(.94f,.72f,.43f),s*.017f,c,Lerp(c,shape[j],.91f));
        }
    }
    public static Device.Tex Leaves(Device d){
        using(Ink k=new Ink(512,8411)){
            Rand r=k.rng;
            for(int j=0;j<30;j++){
                float x=r.Range(68,444),y=253+(float)Math.Sqrt(1-M.Sq((x-256)/209))*r.Range(-177,164);
                for(int i=0;i<43;i++){
                    float a=r.F()*M.Tau,size=r.Range(9,31);
                    PointF p=Pt(x+M.Cos(a)*r.Range(9,48),y+M.Sin(a)*r.Range(9,47));
                    float lum=r.Range(.36f,.89f)+j*.0034f+.22f*(256-p.Y)/512f;
                    k.Leaf(p,size,a,Tint(lum,r.F(),r.F()));
                }
            }
            return k.Bake(d);
        }
    }
    public static Device.Tex Falling(Device d){
        using(Ink k=new Ink(256,227)){
            PointF at=Pt(126,157);
            k.Stroke(Tint(.459f,.39f,.25f),3.8f,at,Pt(141,226));
            k.Stroke(Tint(.59f,.47f,.25f),2.4f,Pt(141,226),Pt(152,247));
            for(int i=-3;i<=3;i++){
                float angle=i*.724f+.071f;
                float span=147-5.71f*i*i-8.36f*M.Abs(i);
                float dx=M.Sin(angle),dy=-M.Cos(angle);
                PointF tip=Offset(at,dx*span,dy*span);
                for(int sign=-1;sign<=1;sign+=2){
                    Color fill=Tint(.743f+.074f*sign+.03f*i,.57f+.021f*i,.6f);
                    PointF[] path=new PointF[28];path[0]=at;
                    for(int j=1;j<=26;j++){
                        float t=j/27f;
                        float width=.258f*M.Sin(M.Pi*M.Pow(t,.813f));
                        width+=(j%2==0?-.004f:.041f)*M.Sin(t*M.Pi);
                        if(j==9||j==17)width*=1.31f;
                        float edge=width*span*sign;
                        path[j]=Offset(Lerp(at,tip,t),-dy*edge,dx*edge);
                    }
                    path[27]=tip;
                    k.Shape(fill,path);
                    for(int j=5;j<=23;j+=4)k.Stroke(Tint(.92f,.94f,.64f),.85f,Lerp(at,tip,(j-3)/27f),path[j]);
                }
                k.Stroke(Tint(.93f,.91f,.62f),1.53f,at,Lerp(at,tip,.936f));
            }
            return k.Bake(d);
        }
    }
    void Outline(PointF p,float rx,float ry,float light,int count){
        for(int j=0;j<count;j++){
            float phi=rng.Range(0,M.Tau);
            float r=M.Root(rng.F()),scale=rng.Range(.024f,.115f)*rx;
            r*=1+.116f*M.Sin(phi*8.136f+rx)+.056f*M.Cos(phi*17.3f+ry);
            float a=rx*r*M.Sin(phi),b=ry*r*M.Cos(phi);
            float lum=light*(.824f-.301f*r*M.Cos(phi))*rng.Range(.54f,1.279f);
            Color color=Tint(lum,rng.F(),1);
            using(SolidBrush brush=new SolidBrush(color))g.FillEllipse(brush,p.X+a-scale,p.Y+b-scale,scale*2,scale*1.71f);
        }
    }
    public static Device.Tex Tree(Device d,bool fir){
        using(Ink k=new Ink(512,fir?127:57)){
            Rand r=k.rng;
            Color trunk=Tint(.245f,.48f,0);
            k.Shape(trunk,Pt(237,507),Pt(248,147),Pt(267,73),Pt(261,507));
            if(fir){
                for(int j=0;j<23;j++){
                    float u=j/23f;
                    float x=r.Range(244,261),y=397-u*371;
                    for(int s=-1;s<=1;s+=2){
                        float ext=(34+141*(1-u))*r.Range(.64f,1.28f);
                        PointF end=Pt(x+s*ext,y+r.Range(9,54));
                        k.Stroke(trunk,5,Pt(x,y-30),end);
                        for(int i=0;i<6;i++){
                            float f=i/6f;
                            PointF p=Lerp(Pt(x,y-30),end,f);
                            k.Outline(p,14+r.Range(.112f,.23f)*ext,10+(1-f)*32,.64f+.37f*u,156);
                        }
                    }
                }
            }else{
                for(int j=0;j<43;j++){
                    float phi=j*2.4f,dist=r.Range(.35f,1)*M.S(43,29,j);
                    float x=253+M.Cos(phi)*dist*142,y=200+M.Sin(phi)*dist*113-j*.69f;
                    if(j>32)y-=.53f*(j-32)*12;
                    PointF end=Pt(x,y);
                    if(j<25){
                        PointF bend=Pt(242+(x-242)*.69f,312+(y-312)*.33f);
                        k.Stroke(trunk,8,Pt(251,403),bend);k.Stroke(trunk,5,bend,end);
                    }
                    k.Outline(end,r.Range(41,82),r.Range(29,56),r.Range(.62f,1.06f),837);
                }
            }
            return k.Bake(d);
        }
    }
}