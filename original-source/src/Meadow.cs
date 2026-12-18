using System;
using System.Collections.Generic;
using P=System.IntPtr;
unsafe class Meadow{
    struct Patch{
        public int start,count;public V p;public float rad;
    }
    List<Patch> patches=new List<Patch>();
    P grass,vshader,pshader,mask;
    Device.Tex seed;
    public Meadow(Device d,Land ground,Paths paths){
        vshader=d.Compile("Meadow","Bent",true,3);pshader=d.Compile("Meadow","SunGrass",false);mask=d.Compile("Meadow","GrassMask",false);
        seed=Ink.Grass(d);
        Rand rng=new Rand(3441);
        List<Instance> roots=new List<Instance>(1200000);
        int span=16;
        for(int j=-8;j<71;j++)for(int i=-18;i<18;i++){
            float x=(i+.5f)*span,z=(j+.5f)*span;
            float line=Journey.Route(z);
            float interest=M.S(162,32,M.Abs(x-line))*M.Window(-110,-40,936,1030,z);
            float density=.73f+2.09f*interest;
            float hi=-100,lo=1800;
            int start=roots.Count;
            for(int k=0;k<density*span*span;k++){
                float u=x+rng.Range(-8,8),w=z+rng.Range(-8,8);
                float h=ground.Sample(u,w);
                if(h<1.1f||h>350)continue;
                float slope=ground.Normal(u,w,1.16f).y;
                if(slope<.72f)continue;
                float a=M.Fb(.041f*u,.041f*w),b=M.N(.012f*u,.012f*w+29);
                float woodland=M.Window(470,646,982,1060,w);
                float field=M.S(65,10,M.Abs(u-line))*(1-.68f*woodland);
                float lush=M.S(.19f,.63f,a*.63f+.35f*b+.19f*field);
                float steppe=M.S(95,28,h)*M.S(466,212,M.Abs(u))*(1-.84f*woodland);
                if(w<40&&h>150){
                    steppe=.81f;
                    lush*=M.Lerp(.24f,1,M.S(3,7,M.Abs(u)+M.Abs(w+3)*.34f));
                }
                if(rng.F()>.51f+.72f*lush)continue;
                V color=V.Lerp(rng.Color(0x4d5026,0x969032),rng.Color(0xb17d33,0xedbb64),steppe);
                color*=.83f+.28f*b+.12f*rng.F();
                float len=(.37f+1.14f*lush)*rng.Range(.682f,1.29f)*(1-.36f*woodland);
                float worn=paths.At(u,w,0),verge=paths.At(u,w,2),planted=paths.At(u,w,3);
                len*=1-.894f*M.S(.23f,.85f,worn);
                len*=1-.3f*planted;
                color=V.Lerp(color,new V(.37f,.403f,.13f),.55f*verge+.33f*planted);
                V p=new V(u,h-.058f-.17f*M.S(.49f,.96f,worn),w);
                roots.Add(new Instance(p,len,color,rng.Range(0,M.Tau),rng.F(),rng.F(),rng.F(),slope));
                lo=Math.Min(lo,h);hi=Math.Max(hi,h);
            }
            if(roots.Count>start){
                patches.Add(new Patch{start=start,count=roots.Count-start,p=new V(x,(lo+hi)*.5f,z),rad=(hi-lo)*.5f+14});
            }
        }
        fixed(Instance* r=roots.ToArray())grass=d.Buffer(48*roots.Count,1,(P)r);
        Console.WriteLine("Susuki clumps "+roots.Count);
    }
    public void Draw(Device d,Camera cam,int pass,V focus){
        if(pass>1||cam.p.y>450)return;
        d.Textures(5,seed);d.Programs(vshader,pass==0?pshader:mask,3);
        float tan=cam.Tan;
        foreach(Patch tile in patches){
            V delta=tile.p-cam.p;
            float z=delta.Dot(cam.axis.f),r=tile.rad;
            float dist=delta.Len;
            if(dist>231+r)continue;
            if(pass==0){
                if(z<-r||M.Abs(delta.Dot(cam.axis.u))>z*tan+r*1.42f||M.Abs(delta.Dot(cam.axis.r))>z*tan*1.778f+r*1.83f)continue;
            }else if((tile.p-focus).Len>66+r)continue;
            d.Sprites(grass,tile.count,pass==1?6:dist<61?18:dist<116?12:6,48,tile.start);
        }
    }
}