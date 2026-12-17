using System;
using System.Collections.Generic;

sealed partial class Kingdom {
    // Positions are shared by the geometry and its luminous paper halo.
    internal readonly List<Instance> lights=new List<Instance>();
    void Pendant(V suspension,float cord,float radius){
        V top=suspension.Up(-cord);
        m.Beam(suspension,top,.042f*radius,Shutter,5,6);
        V c=top.Up(-1.31f*radius);
        float[] shape={.561f,.865f,.976f,1,.971f,.82f,.57f};
        for(int j=0;j<6;j++){
            V a=top.Up(-.426f*radius*j),b=a.Up(-.426f*radius);
            m.Tube(a,V.Lerp(a,b,.5f),b,shape[j]*radius,shape[j+1]*radius,V.Hex(0xf57821),13,1,12);
        }
        for(int j=-1;j<=1;j+=2){
            V end=c.Up(j*1.27f*radius);
            m.Beam(end,end.Up(j*.21f*radius),.757f*radius,Shutter,5,12);
            m.Beam(end,end.Up(j*.073f*radius),.79f*radius,Gold,7,12);
        }
        V baseP=c.Up(-1.51f*radius);
        m.Beam(baseP,baseP.Up(-.647f*radius),.071f*radius,Gold,7);
        Flag(baseP.Up(-.587f*radius),.281f*radius,radius*1.12f);
        lights.Add(new Instance(origin+ax.Local(c)*scale,radius*scale,new V(1.12f,.331f,.037f),0,.37f,c.x,c.y,0));
    }
    void AtGate(){
        for(int s=-1;s<=1;s+=2){
            V top=new V(13.34f*s,19.313f,-.83f);
            m.Beam(top+V.X*(s*2.76f),top,.179f,Shutter);
            m.Beam(top+V.X*(s*2.61f)-V.Y*2.13f,top+V.X*(s*.24f),.135f,Gold,7);
            Pendant(top,.841f,.879f);
            Pendant(top+V.X*(s*1.69f),2.81f,.553f);
            V p=new V(21.3f*s,25.015f,-.78f);
            Pendant(p,.87f,.569f);
            for(int i=0;i<9;i++){
                V x=new V((14.62f-i*.486f)*s,18.841f-.219f*i,-.17f);
                Flag(x,.233f,.57f+.44f*M.Cos(i));
            }
        }
    }
    void WindRoad(){
        // Ceremonial poles at the departure ledge. Nothing spans the leap.
        for(int s=-1;s<=1;s+=2){
            Begin(land.Point(14.67f*s,4.8f),.063f*s,1);
            Column(0,-2.4f,0,11.4f,.219f,Lacquer);
            Column(0,-.7f,0,2.15f,.451f,Stone);
            Column(0,7.53f,0,.27f,.289f,Gold);
            Block(-s*.51f,7.97f,0,4.2f,.29f,.341f,Timber);
            Block(-s*.53f,8.16f,0,4.78f,.11f,.51f,Gold,7);
            Pendant(new V(-2.16f*s,8,0),.469f,.493f);
            Pendant(new V(-1.03f*s,7.99f,0),1.37f,.309f);
            Flag(new V(1.1f*s,7.77f,0),.88f,5.64f);
            End();
            solids.Add(new Bound(origin,.47f,9.32f));
        }
        // The suspended path is built from curved ropes and individual slats.
        float z=1046;
        Begin(new V(Journey.Route(z),29.3f,z),-.197f,1);
        float half=65;
        V last=V.Zero;
        for(int j=0;j<=120;j++){
            float h=j/60f-1;
            V p=new V(half*h,13.8f*h*h+.13f*M.Sin(j*.3f),.646f*M.Cos(h*4.6f));
            if(j>0){
                V a=(p+last)*.5f;
                V tangent=(p-last).Unit;
                if(j!=43&&j!=91&&j!=92){
                    V side=new V(0,.091f*M.Sin(j*58.41f),1);
                    m.Box(a,tangent*(.484f+.035f*M.Cos(5*j)),V.Y*.148f,side*(2.41f+.29f*M.Cos(6.43f*j)),Timber*(.891f+.198f*M.Sin(j*78.3f)));
                }
                for(int s=-1;s<=1;s+=2){
                    V off=V.Z*(s*1.831f),cable=off+V.Y*2.74f;
                    m.Beam(last+off,p+off,.228f,Lacquer);
                    m.Beam(last+cable,p+cable,.136f,BoneRope);
                    m.Beam(last+cable-V.Y*1.29f,p+cable-V.Y*1.29f,.057f,BoneRope);
                    if(j%3==0)m.Beam(p+off,p+cable,.089f,BoneRope);
                    if(j%12==0)m.Beam(p+off-V.Y,p+cable+V.Y*.7f,.211f,Vermilion);
                }
                if(j%4==0)solids.Add(new Bound(origin+ax.Local(a).Up(-.412f),2.389f,3.62f));
                if(j%6==0){
                    V hook=a-V.Z*1.972f;
                    Pendant(hook,1.04f+.869f*M.Sin(j*2.18f),.52f);
                    Flag(hook+V.X*1.6f,.341f,2.18f+.4f*M.Sin(j));
                }
            }
            last=p;
        }
        End();
        // A line of votive lamps rests beneath the second arch.
        Begin(new V(Journey.Route(1352),32,1352),-.16f,1);
        last=V.Zero;
        for(int j=0;j<=48;j++){
            float h=j/24f-1;
            V p=new V(44*h,17*h*h,0);
            if(j>0)m.Beam(last,p,.137f,BoneRope);
            if(j%4==0)Pendant(p,.471f+.85f*M.Abs(M.Sin(j)),.588f);
            else Flag(p,.44f,1.08f+.32f*M.Cos(j*2));
            last=p;
        }
        End();
    }
    static readonly V BoneRope=V.Hex(0xbb8555);
}