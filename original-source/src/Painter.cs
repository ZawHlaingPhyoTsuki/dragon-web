using System;
using System.IO;
using System.Diagnostics;
using System.Runtime.InteropServices;
using P=System.IntPtr;
using Tex=Device.Tex;

partial class Painter:IDisposable{
    public readonly Land land;
    internal Device d;
    float[] constants=new float[128*4];
    bool mirror,rangeValid;
    public bool ultra=true,comfort,cinema,adaptive=true;
    bool rolling,hasHistory;
    int frameId;
    Camera prevCam;
    Pose prevPose;
    Tex history,resolve,river,riverZ;
    P resolvePass,display;
    
    V rangeCenter;
    float rangeAge;
    Tex reflection,reflectionZ,slate;
    Tex frame,depth,grain,volume,s0,s1,s2,air,weather,bright,wide,blurA,blurB,graded;
    P accumulate,expose,audit;
    public bool visibility,clearView,manual;
    Tex film;
    int sample,samples=1;
    P standard,solid,shadow,surface,freeSurface,clouds,fog,bloom,grade,finish;
    V sun=new V(.301f,.318f,.912f).Unit;
    V lx,ly;
    V[] centers=new V[4];
    float[] widths={0,54,312,2190};
    Batch water;
    const int HDR=10;
    public Painter(P window,Land ground,bool mastering=false,Action<float> progress=null){
        land=ground;d=new Device(window);ultra=!d.Live;
        if(!mastering){
            history=d.Surface(1920,1080,HDR);resolve=d.Surface(1920,1080,HDR);
            resolvePass=d.Compile("Temporal","Resolve",false);
            display=d.Compile("Temporal","Display",false);
            river=d.Surface(960,540,HDR);riverZ=d.Surface(960,540,39,true);
        }
        standard=d.Compile("Air","Panel",true);
        solid=d.Compile("Surface","Solid",true,4);
        shadow=d.Compile("Surface","Shadow",false);
        surface=d.Compile("Surface","surface",false);
        freeSurface=mastering?surface:d.Compile("Surface","freeSurface",false,0,"FREE_CAMERA");
        if(progress!=null)progress(.27f);
        clouds=d.Compile("Air","Clouds",false);
        audit=d.Compile("Air","Audit",false);
        fog=d.Compile("Air","Atmosphere",false);
        bloom=d.Compile("Air","Bloom",false);
        grade=d.Compile("Air","Grade",false);finish=d.Compile("Air","Finish",false);
        if(progress!=null)progress(.48f);
        reflection=d.Surface(1920,1080,HDR);reflectionZ=d.Surface(1920,1080,39,true);
        frame=d.Surface(1920,1080,HDR);depth=d.Surface(1920,1080,39,true);
        air=d.Surface(1920,1080,HDR);graded=d.Surface(1920,1080,HDR);
        weather=mastering?d.Surface(1920,1080,HDR):d.Surface(960,540,HDR);
        if(mastering){
            film=d.Surface(1920,1080,HDR);
            accumulate=d.Compile("Air","Accumulate",false);
            expose=d.Compile("Air","Expose",false);
        }
        bright=d.Surface(480,270,HDR);blurA=d.Surface(480,270,HDR);
        wide=d.Surface(240,135,HDR);blurB=d.Surface(240,135,HDR);
        s0=d.Surface(2048,2048,39,true);s1=d.Surface(2048,2048,39,true);s2=d.Surface(3072,3072,39,true);
        grain=Fields.Grain(d);volume=Fields.Volume(d);slate=Fields.Slate(d);
        if(progress!=null)progress(.60f);
        lx=V.Y.Cross(-sun).Unit;ly=(-sun).Cross(lx).Unit;
        land.Upload(d);
        Mesh m=new Mesh();
        m.Face(new V(-18000,0,-18000),new V(-18000,0,18000),new V(18000,0,18000),new V(18000,0,-18000),V.Y,1);
        water=m.Bake(d);
        if(progress!=null)progress(.68f);
        InitArt();
        if(progress!=null)progress(.96f);
    }
    partial void InitArt();
    partial void Animate(Pose pose,Camera cam);
    partial void DrawArt(int pass,Pose pose,Camera cam);
    partial void Overlay(Pose pose,Camera cam);
    void Set(int k,V p,float a=0){int i=k*4;constants[i]=p.x;constants[i+1]=p.y;constants[i+2]=p.z;constants[i+3]=a;}
    void Full(P program,Tex target){
        d.RenderTo(target);d.Programs(standard,program);d.Full();
    }
    void Blur(Tex source,Tex target,float x,float y,float lum){
        Set(14,new V(x,y,lum));d.Constants(constants);
        d.Textures(8,source);Full(bloom,target);
    }
    void Scene(int pass,Pose pose,Camera cam){
        Set(9,new V(pass,offsetX,offsetY));d.Constants(constants);
        d.Programs(solid,pass==0?(clearView&&!mirror?freeSurface:surface):P.Zero,1);
        if(pass==0)d.Textures(7,slate);
        land.Draw(d,cam,pass,centers[pass],widths[pass]);
        if(pass==0&&!mirror){water.Draw(d);d.Mark(4);}
        DrawArt(pass,pose,cam);
    }
    float offsetX,offsetY;
    public void Draw(Pose a,Camera cam,float jitterX=0,float jitterY=0){
        rolling=d.Live&&!visibility&&adaptive;
        if(rolling){
            hasHistory=hasHistory&&prevPose.time<=a.time&&a.time-prevPose.time<.12f&&(cam.p-prevCam.p).Len<13&&cam.axis.f.Dot(prevCam.axis.f)>.886f;
            int n=frameId++ & 7;
            jitterX=((n*5+3)%8+.5f)/8-.5f;
            jitterY=((n*3+n/2*4)%8+.5f)/8-.5f;
        }else hasHistory=false;
        offsetX=jitterX;offsetY=jitterY;
        Set(0,cam.p,a.time);Set(1,cam.axis.r,cam.Tan);Set(2,cam.axis.u);Set(3,cam.axis.f);
        Set(18,new V(clearView?1:0,samples>1?1:0,ultra?1:0),comfort?1:0);
        Set(20,new V(a.speed,(a.p-cam.p).Len,cinema||samples>1?1:0),a.flap);
        Set(4,sun);Set(5,lx);Set(6,ly);Set(7,a.p,a.wind);Set(8,a.Axis.f,a.bank);
        for(int i=1;i<4;i++){
            float unit=widths[i]*2/(i==3?3072:2048);
            V p=a.p+cam.axis.f*(.36f*widths[i]);
            float u=p.Dot(lx),v=p.Dot(ly);
            centers[i]=p-lx*(u-unit*(float)Math.Round(u/unit))-ly*(v-unit*(float)Math.Round(v/unit));
            Set(i+10,centers[i],widths[i]);
        }
        // The outer field covers kilometres of stationary mountains. Keep its
        // snapped light-space transform between refreshes in interactive play.
        bool cache=d.Live&&rangeValid&&(rangeCenter-centers[3]).Len<184&&
            a.time>=rangeAge&&a.time-rangeAge<3.1f;
        if(cache){
            centers[3]=rangeCenter;
            Set(13,rangeCenter,widths[3]);
        }else{
            rangeCenter=centers[3];rangeValid=true;rangeAge=a.time;
        }
        Animate(a,cam);d.Previous();
        d.Unbind();
        d.Textures(0,grain,volume);d.Textures(15,city.paths.texture);
        d.RasterMode(true);
        if(cache)d.Mark(0);
        for(int i=cache?2:3;i>=1;i--){
            d.RenderTo(null,i==3?s2:i==2?s1:s0,true);
            Scene(i,a,cam);d.Mark(3-i);
        }
        d.RasterMode(false);
        mirror=true;
        Camera under=cam;
        under.p.y=-under.p.y;under.axis.r.y*=-1;under.axis.u.y*=-1;under.axis.f.y*=-1;
        Set(0,under.p,a.time);Set(1,under.axis.r,cam.Tan);Set(2,under.axis.u);Set(3,under.axis.f);
        Set(15,V.X);
        bool small=!ultra&&river!=null;
        Tex reflected=small?river:reflection,reflectedZ=small?riverZ:reflectionZ;
        bool looksUp=cam.axis.f.y>cam.Tan*(Math.Abs(cam.axis.r.y)*1.779f+Math.Abs(cam.axis.u.y))+.01f;
        d.RenderTo(reflected,reflectedZ,!looksUp);d.Textures(2,s0,s1,s2);
        if(!looksUp)Scene(0,a,under);
        d.Mark(3);
        mirror=false;
        Set(15,V.Zero);
        Set(0,cam.p,a.time);Set(1,cam.axis.r,cam.Tan);Set(2,cam.axis.u);Set(3,cam.axis.f);
        d.RenderTo(frame,depth,true);d.Textures(13,reflected,reflectedZ);Scene(0,a,cam);
        if(visibility){
            d.RenderTo(d.screen);d.Textures(8,frame,depth);d.Programs(standard,audit);d.Full();return;
        }
        Overlay(a,cam);d.Mark(11);
        d.RenderTo(weather);d.Textures(8,frame,depth);
        d.Programs(standard,clouds);d.Full();d.Mark(12);
        d.RenderTo(air);d.Textures(10,weather);
        d.Programs(standard,fog);d.Full();d.Mark(13);
        d.RenderTo(blurA);Blur(air,blurA,3.8f,0,1);d.RenderTo(bright);Blur(blurA,bright,0,3.8f,0);
        d.RenderTo(blurB);Blur(bright,blurB,10,0,0);d.RenderTo(wide);Blur(blurB,wide,0,10,0);
        d.Textures(8,air,depth,weather,bright,wide);Full(grade,graded);d.Mark(14);
        if(rolling){
            if(!hasHistory){prevCam=cam;prevPose=a;}
            Set(32,prevCam.p,hasHistory?1:0);Set(33,prevCam.axis.r,prevCam.Tan);
            Set(34,prevCam.axis.u,a.time-prevPose.time);Set(35,prevCam.axis.f);
            Set(36,prevPose.p);Set(37,prevPose.Axis.r);Set(38,prevPose.Axis.u);Set(39,prevPose.Axis.f);
            d.Constants(constants);
            d.RenderTo(resolve);d.Textures(8,graded,depth,history,frame);
            d.Programs(standard,resolvePass);d.Full();
            d.RenderTo(d.screen);d.Textures(8,resolve);
            d.Programs(standard,display);d.Full();
            Tex swap=history;history=resolve;resolve=swap;
            prevCam=cam;prevPose=a;hasHistory=true;
            d.Mark(15);
        }else if(samples==1){
            d.RenderTo(d.screen);d.Textures(8,graded);
            d.Programs(standard,finish);d.Full();d.Mark(15);
        }else{
            d.RenderTo(film,null,sample==0,0,2);
            Set(19,new V(1f/samples,0,0));d.Constants(constants);
            d.Textures(8,graded);d.Programs(standard,accumulate);d.Full();
            if(sample==samples-1){
                d.RenderTo(d.screen);d.Textures(8,film);
                d.Programs(standard,expose);d.Full();
            }
        }
    }
    public void RenderFrame(Budget b,int index,int quality,byte[] output){
        samples=quality;
        for(sample=0;sample<samples;sample++){
            float fraction=(sample+.5f)/samples-.5f;
            float shutter=.405f-.089f*M.Window(7.92f,9.34f,11.76f,13.41f,index/60f);
            float t=(index+fraction*shutter)/60;
            float jx=((sample*5)%samples+.5f)/samples-.5f;
            float jy=((sample*7+sample/3*3)%samples+.5f)/samples-.5f;
            if(samples==12){
                int[] perm={5,10,1,8,3,7,0,11,4,9,2,6};
                jy=(perm[sample]+.5f)/samples-.5f;
            }
            if(samples==16){
                int[] strata={7,13,1,10,4,15,2,9,5,12,0,11,6,14,3,8};
                jy=(strata[sample]+.5f)/16-.5f;
            }
            Pose a=Journey.At(M.Max(0,t));Camera c=Journey.Shot(a);
            b.Begin();
            Draw(a,c,jx,jy);
            if(sample==samples-1)d.ReadPixels(output);else d.WaitGpu();
            b.End();
        }
    }
    public void Dispose(){d.Dispose();}
}