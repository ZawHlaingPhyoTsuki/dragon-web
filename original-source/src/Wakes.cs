using System;
using P=System.IntPtr;

sealed class Wakes{
    const int Knots=39;
    struct Track{public V l,r,up,side;public float time,power,humid;}
    readonly Track[] trail=new Track[Knots];
    readonly Vertex[] v=new Vertex[Knots*2*4];
    readonly int[] idx=new int[(Knots-1)*6*4];
    readonly Device d;
    P slip,evaporate;Batch curves;
    int count,nv,ni;
    static Track At(Pose a,Wyrm wyrm){
        Axes ax=a.Axis;
        Track k=new Track();
        k.time=a.time;k.up=ax.u;k.side=ax.r;
        k.l=a.p+ax.Local(wyrm.Tip(-1));k.r=a.p+ax.Local(wyrm.Tip(1));
        float cloud=M.Window(155,252,511,595,a.p.y);
        float spray=M.S(27,8,a.p.y)*M.Window(864,998,1466,1590,a.p.z);
        float fast=M.S(62,84,a.speed);
        k.humid=M.Max(cloud,spray);
        k.power=M.S(40,65,a.speed)*(.27f*fast+.73f*cloud+.33f*spray)*(.79f+.21f*a.flap);
        return k;
    }
    public Wakes(Device device){
        d=device;slip=d.Compile("Wake","Slip",true);evaporate=d.Compile("Wake","Evaporate",false);
        curves=new Batch(d,v,idx,true);
    }
    public void Prepare(Pose a,Camera c,Wyrm wyrm,bool free){
        nv=ni=0;
        if(free){
            float dt=a.time-trail[0].time;
            if(dt<0||dt>.153f)count=0;
            if(dt>.0001f||count==0){
                for(int i=Math.Min(Knots-1,count);i>0;i--)trail[i]=trail[i-1];
                count=Math.Min(count+1,Knots);
            }
            trail[0]=At(a,wyrm);
        }else{
            count=0;
            if(a.speed<32||a.time>44)return;
            // Every subframe reconstructs its own trail. Starting in the middle
            // of a render therefore always gives exactly the same vortex.
            int n=(a.p.y<110?25:Knots);
            for(int i=0;i<n;i++){
                Pose old=i==0?a:Journey.At(a.time-i*.0135f);
                if(i!=0)wyrm.PoseRig(old);
                trail[count++]=At(old,wyrm);
            }
            wyrm.PoseRig(a);
        }
        if(count<2)return;
        for(int sign=-1;sign<=1;sign+=2)for(int ribbon=0;ribbon<2;ribbon++){
            int start=nv;
            V last=V.Zero;
            for(int i=0;i<count;i++){
                Track k=trail[i];
                float age=a.time-k.time;
                float f=M.Sat(age/.48f);
                float strength=k.power*(1-M.S(.021f,.394f,age));
                float theta=age*11.18f+ribbon*2.97f+M.Sin(k.time*3.61f)*.37f;
                V roll=(k.side*(sign*M.Cos(theta))+k.up*M.Sin(theta));
                V head=sign<0?k.l:k.r;
                V p=head+roll*(.074f+f*.623f)+V.X*(age*2.16f)+V.Y*(age*(1.7f+.83f*M.Sin(k.time*6)));
                V tangent=i>0?(p-last).Unit:-a.Axis.f;
                float scale=ribbon==0?.57f:1.82f;
                float w=(.022f+f*(.427f+.87f*k.humid))*scale;
                V side=tangent.Cross(c.p-p).Unit*w;
                float opacity=strength*(ribbon==0?.71f:.17f)*M.S(1,.2f,f);
                v[nv++]=new Vertex(p-side,roll,V.Y,0,0,f,opacity,k.time);
                v[nv++]=new Vertex(p+side,roll,V.Y,0,1,f,opacity,k.time);
                last=p;
                if(i==0)continue;
                int j=start+(i-1)*2;
                idx[ni++]=j;idx[ni++]=j+2;idx[ni++]=j+1;idx[ni++]=j+1;idx[ni++]=j+2;idx[ni++]=j+3;
            }
        }
        curves.Update(d,v,nv,idx,ni);
    }
    public void Draw(){
        if(ni==0)return;
        d.StateMode(2,1);
        d.Programs(slip,evaporate,1);
        curves.Draw(d);d.StateMode(1,0);
    }
}