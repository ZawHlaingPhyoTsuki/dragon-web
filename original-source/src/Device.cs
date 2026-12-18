using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using P=System.IntPtr;

// Small Direct3D 11 binding. All GPU objects live for the lifetime of one session.
unsafe sealed class Device : IDisposable {
    internal const int W=1920,H=1080;
    const int ShaderResource=8, Target=32, Depth=64;
    static readonly P nil=P.Zero;
    static T Fn<T>(P self,int slot) where T:class{return Native.Proc<T>(self,slot);}
    static void Test(int hr,string step){Native.Check(hr,"D3D11 "+step);}
    [StructLayout(LayoutKind.Sequential)]
    struct SwapDesc {
        public int width,height,numerator,denominator,format,scanline,scaling,samples,quality,usage,count;
        public P hwnd; public int windowed,effect,flags;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Sub {public P data;public int pitch,slice;}
    [StructLayout(LayoutKind.Sequential)]
    struct Element {public P name;public int id,format,slot,offset,type,step;}
    [StructLayout(LayoutKind.Sequential)]
    struct Viewport {public float x,y,w,h,min,max;}
    [DllImport("d3d11")]static extern int D3D11CreateDeviceAndSwapChain(P ad,int driver,P soft,int flags,P levels,int count,int sdk,ref SwapDesc swap,out P chain,out P device,out int level,out P ctx);
    [DllImport("d3d11")]static extern int D3D11CreateDevice(P ad,int driver,P soft,int flags,P levels,int count,int sdk,out P device,out int level,out P ctx);
    [DllImport("d3dcompiler_47",CharSet=CharSet.Ansi,ExactSpelling=true)] static extern int D3DCompile(byte[] code,P length,string name,P defines,P includes,string entry,string profile,uint flags,uint flags2,out P shader,out P errors);
    delegate int GetBuffer(P chain,int idx,ref Guid iid,out P tex);
    delegate int Swap(P chain,int vsync,int flags);
    delegate int Init(P self,int* desc,Sub* src,out P dest);
    delegate int View(P self,P tex,int* desc,out P view);
    delegate int State(P self,int* desc,out P state);
    delegate int Shader(P self,P bytes,P length,P link,out P shader);
    delegate int Layout(P self,Element* elm,int count,P bytes,P len,out P layout);
    delegate P Blob(P self);
    delegate void Set(P self,P a);
    delegate void SetI(P self,int a);
    delegate void Set2(P self,P a,P b);
    delegate void SetIdx(P self,P buf,int fmt,int offset);
    delegate void SetStage(P self,P shader,P link,int count);
    delegate void Bind(P self,int id,int count,P* list);
    delegate void VBuffers(P self,int id,int count,P* list,int* strides,int* offsets);
    delegate void Outputs(P self,int count,P* rtv,P dsv);
    delegate void Blend(P self,P state,P factor,uint mask);
    delegate void ZState(P self,P state,int stencil);
    delegate void Port(P self,int count,Viewport* vp);
    delegate void Clear(P self,P rtv,float* rgba);
    delegate void ClearZ(P self,P dsv,int flags,float depth,byte stencil);
    delegate void Update(P self,P data,int n,P box,P source,int stride,int slice);
    delegate int Map(P self,P data,int n,int type,int flags,out Sub result);
    delegate void Unmap(P self,P data,int n);
    delegate void DrawOp(P self,int count,int start);
    delegate void DrawIndexOp(P self,int count,int start,int baseVertex);
    delegate void DrawInstOp(P self,int count,int instances,int start,int baseVertex,int startInst);
    delegate void DrawMultiOp(P self,int count,int instances,int start,int startInst);
    delegate int Poll(P self,P query,P data,int size,int flags);

    P dev,ctx,chain,back,zOn,zOff,zRead,blendAlpha,blendPlus,raster,rsShade,constant,eventq;
    P layout,instLayout,particleLayout,instanceOnly;
    P stampA,stampB,frequency;
    public static bool Analyze;
    internal bool Live{get{return chain!=nil;}}
    P[] markers;
    public double[] stages=new double[16];
    public void Mark(int step){
        if(markers!=null)Fn<Set>(ctx,28)(ctx,markers[step]);
    }
    public double GPUSeconds{get;private set;}
    readonly List<P> lifetime=new List<P>();
    readonly Dictionary<string,P> shaders=new Dictionary<string,P>();
    readonly Dictionary<string,byte[]> sources=new Dictionary<string,byte[]>();
    P Keep(P p){lifetime.Add(p);return p;}
    SetStage vs,ps; Bind psRes,vsRes; Set setLayout;VBuffers setVB;SetIdx setIB;
    DrawOp draw;DrawIndexOp indexed;DrawInstOp many;DrawMultiOp multi;
    Update update; Map map;Unmap unmap; Poll poll;
    public class Tex {
        public int w,h;
        public P tex,srv,rtv,dsv;
    }
    internal Tex screen,stage;
    public Device(P window) {
        int level;
        if(window!=nil){
            SwapDesc s=new SwapDesc{width=W,height=H,denominator=1,format=87,samples=1,usage=32,count=2,hwnd=window,windowed=1,effect=4};
            Test(D3D11CreateDeviceAndSwapChain(nil,1,nil,32,nil,0,7,ref s,out chain,out dev,out level,out ctx),"swap chain");
            Guid id=new Guid("6f15aaf2-d208-4e89-9ab4-489535d34f9c");
            Test(Fn<GetBuffer>(chain,9)(chain,0,ref id,out back),"back buffer");Keep(back);
        } else Test(D3D11CreateDevice(nil,1,nil,32,nil,0,7,out dev,out level,out ctx),"hardware");
        if(level<0xb000)throw new Exception("Direct3D feature level 11 is required");
        vs=Fn<SetStage>(ctx,11);ps=Fn<SetStage>(ctx,9);psRes=Fn<Bind>(ctx,8);vsRes=Fn<Bind>(ctx,25);
        setLayout=Fn<Set>(ctx,17);setVB=Fn<VBuffers>(ctx,18);setIB=Fn<SetIdx>(ctx,19);
        draw=Fn<DrawOp>(ctx,13);indexed=Fn<DrawIndexOp>(ctx,12);many=Fn<DrawInstOp>(ctx,20);multi=Fn<DrawMultiOp>(ctx,21);
        update=Fn<Update>(ctx,48);map=Fn<Map>(ctx,14);unmap=Fn<Unmap>(ctx,15);poll=Fn<Poll>(ctx,29);
        screen=Surface(W,H,87);
        if(chain==nil)stage=Surface(W,H,87,false,true);
        zOn=DepthState(1,1);zOff=DepthState(0,0);zRead=DepthState(1,0);
        raster=Raster(0);rsShade=Raster(1);
        blendAlpha=BlendState(6);blendPlus=BlendState(2);
        eventq=MakeState(24,new int[2]);
        if(chain!=nil){
            stampA=MakeState(24,new int[]{2,0});stampB=MakeState(24,new int[]{2,0});
            frequency=MakeState(24,new int[]{3,0});
            if(Analyze){
                markers=new P[16];
                for(int k=0;k<markers.Length;k++)markers[k]=MakeState(24,new int[]{2,0});
            }
        }
        Fn<SetI>(ctx,24)(ctx,4);
        constant=Buffer(16*128,4);
        P c=constant; Fn<Bind>(ctx,7)(ctx,0,1,&c); Fn<Bind>(ctx,16)(ctx,0,1,&c);
        P* sam=stackalloc P[4];
        sam[0]=Sampler(0x15,1);sam[1]=Sampler(0x15,3);sam[2]=Sampler(0,3);sam[3]=Sampler(0x95,3);
        Fn<Bind>(ctx,10)(ctx,0,4,sam);Fn<Bind>(ctx,26)(ctx,0,4,sam);
        RasterMode(false);
    }
    int F(float f){return *(int*)&f;}
    P MakeState(int index,int[] d){
        P p;fixed(int* a=d)Test(Fn<State>(dev,index)(dev,a,out p),"create state "+index);return Keep(p);
    }
    P Raster(int shadow){
        return MakeState(22,new int[]{3,1,0,shadow==0?0:6,F(0),F(shadow*1.2f),1,0,0,0});
    }
    P DepthState(int enabled,int write){
        return MakeState(21,new int[]{enabled,write,4,0,0xffff,1,1,1,8,1,1,1,8});
    }
    P BlendState(int dst){
        int[] d=new int[66];d[2]=1;d[3]=5;d[4]=dst;d[5]=1;d[6]=2;d[7]=6;d[8]=1;d[9]=15;
        return MakeState(20,d);
    }
    P Sampler(int filter,int address){
        return MakeState(23,new int[]{filter,address,address,address,0,1,4,0,0,0,0,0,F(1000)});
    }
    internal Tex Surface(int w,int h,int fmt,bool depth=false,bool read=false,P pixels=default(P),int pitch=0,bool mips=false,int slices=0){
        Tex t=new Tex{w=w,h=h};
        int bind=read?0:ShaderResource|(depth?Depth:((pixels==nil||mips)?Target:0));
        int[] desc=slices==0?new int[]{w,h,mips?0:1,1,fmt,1,0,read?3:0,bind,read?0x20000:0,mips?1:0}:
            new int[]{w,h,slices,mips?0:1,fmt,0,bind,0,mips?1:0};
        Sub sub=new Sub{data=pixels,pitch=pitch,slice=pitch*h};
        fixed(int* d=desc)Test(Fn<Init>(dev,slices==0?5:6)(dev,d,pixels==nil||mips?null:&sub,out t.tex),"surface "+w+"x"+h);
        Keep(t.tex);
        if(depth){
            int* data=stackalloc int[6];for(int i=0;i<6;i++)data[i]=0;
            data[0]=40;data[1]=3;
            Test(Fn<View>(dev,10)(dev,t.tex,data,out t.dsv),"depth view");Keep(t.dsv);
            data[0]=41;data[1]=4;data[3]=1;
            Test(Fn<View>(dev,7)(dev,t.tex,data,out t.srv),"depth read");Keep(t.srv);
        }else if(!read){
            Test(Fn<View>(dev,7)(dev,t.tex,null,out t.srv),"texture view");Keep(t.srv);
            if(pixels==nil){Test(Fn<View>(dev,9)(dev,t.tex,null,out t.rtv),"render view");Keep(t.rtv);}
            if(mips){
                update(ctx,t.tex,0,nil,pixels,pitch,pitch*h);Fn<Set>(ctx,54)(ctx,t.srv);
            }
        }
        return t;
    }
    internal Tex Texture(byte[] image,int w,int h,int fmt=28,int stride=4,bool mip=true,int slices=0){
        fixed(byte* p=image)return Surface(w,h,fmt,false,false,(P)p,w*stride,mip,slices);
    }
    internal void Overwrite(Tex t,byte[] pixels){
        if(pixels.Length!=t.w*t.h*4)throw new ArgumentException("Texture update size");
        fixed(byte* p=pixels)update(ctx,t.tex,0,nil,(P)p,4*t.w,pixels.Length);
    }
    public P Buffer(int bytes,int kind,P source=default(P),bool dynamic=false){
        int* desc=stackalloc int[6]; desc[0]=bytes;desc[1]=dynamic?2:(source==nil?0:1);desc[2]=kind;desc[3]=dynamic?0x10000:0;desc[4]=desc[5]=0;
        P buffer;Sub init=new Sub{data=source};
        Test(Fn<Init>(dev,3)(dev,desc,source==nil?null:&init,out buffer),"buffer "+bytes);return Keep(buffer);
    }
    public void Upload(P dest,P src,int size){
        Sub mem;Test(map(ctx,dest,0,4,0,out mem),"dynamic buffer");
        BufferCopy(mem.data,src,size);unmap(ctx,dest,0);
    }
    [DllImport("kernel32.dll",EntryPoint="RtlMoveMemory")]static extern void BufferCopy(P dest,P src,int n);
    public void Constants(float[] data){
        fixed(float* f=data)update(ctx,constant,0,nil,(P)f,0,0);
    }
    public P Compile(string file,string entry,bool vertex,int elements=0,string define=null){
        P result;
        if(shaders.TryGetValue(entry,out result))return result;
        byte[] source;
        string key=file+(define??"");
        if(!sources.TryGetValue(key,out source)){
            string header=define==null?"":"#define "+define+" 1\n";
            source=Encoding.UTF8.GetBytes(header+File.ReadAllText("shaders/Common.hlsl")+"\n"+File.ReadAllText("shaders/"+file+".hlsl"));
            sources.Add(key,source);
        }
        P blob,errors;
        int hr=D3DCompile(source,(P)source.Length,file,nil,nil,entry,vertex?"vs_5_0":"ps_5_0",1u<<15,0,out blob,out errors);
        if(errors!=nil){
            string msg=Marshal.PtrToStringAnsi(Fn<Blob>(errors,3)(errors));
            Native.Drop(ref errors); if(hr<0)throw new Exception("Shader "+entry+"\n"+msg);
            Console.WriteLine(msg);
        }
        Test(hr,entry);
        P start=Fn<Blob>(blob,3)(blob),length=Fn<Blob>(blob,4)(blob);
        Test(Fn<Shader>(dev,vertex?12:15)(dev,start,length,nil,out result),entry);
        Keep(result);shaders.Add(entry,result);
        if(vertex&&elements>0){
            P name=Marshal.StringToHGlobalAnsi("TEXCOORD");P input;
            Element* e=stackalloc Element[elements];
            for(int i=0;i<elements;i++){
                bool inst=i>=4||elements<=3;
                e[i]=new Element{name=name,id=i,format=2,slot=inst&&elements>4?1:0,offset=16*(i>=4?i-4:i),type=inst?1:0,step=inst?1:0};
            }
            Test(Fn<Layout>(dev,11)(dev,e,elements,start,length,out input),"layout "+entry);
            Marshal.FreeHGlobal(name);Keep(input);
            if(elements==4)layout=input;else if(elements==3)particleLayout=input;else if(elements==2)instanceOnly=input;else instLayout=input;
        }
        Native.Drop(ref blob);
        return result;
    }
    public void Programs(P v,P p,int geom=0){
        vs(ctx,v,nil,0);ps(ctx,p,nil,0);
        setLayout(ctx,geom==1?layout:geom==2?instLayout:geom==3?particleLayout:geom==4?instanceOnly:nil);
    }
    public void Textures(int start,params Tex[] list){
        P* handles=stackalloc P[list.Length];
        for(int i=0;i<list.Length;i++)handles[i]=list[i]==null?nil:list[i].srv;
        psRes(ctx,start,list.Length,handles);vsRes(ctx,start,list.Length,handles);
    }
    public void Unbind(){
        P* handles=stackalloc P[16];for(int i=0;i<16;i++)handles[i]=nil;
        psRes(ctx,0,16,handles);vsRes(ctx,0,16,handles);
    }
    public void RenderTo(Tex color,Tex depth=null,bool clear=false,int depthMode=1,int blend=0){
        P view=color==null?nil:color.rtv;
        Fn<Outputs>(ctx,33)(ctx,view==nil?0:1,&view,depth==null?nil:depth.dsv);
        Tex dim=color??depth;
        Viewport port=new Viewport{w=dim.w,h=dim.h,max=1};
        Fn<Port>(ctx,44)(ctx,1,&port);
        if(clear){
            float* f=stackalloc float[4];f[0]=f[1]=f[2]=f[3]=0;
            if(view!=nil)Fn<Clear>(ctx,50)(ctx,view,f);
            if(depth!=null)Fn<ClearZ>(ctx,53)(ctx,depth.dsv,1,1,0);
        }
        StateMode(depth==null?0:depthMode,blend);
    }
    public void RasterMode(bool shade){Fn<Set>(ctx,43)(ctx,shade?rsShade:raster);}
    public void StateMode(int z,int blend){
        Fn<ZState>(ctx,36)(ctx,z==0?zOff:z==1?zOn:zRead,0);
        Fn<Blend>(ctx,35)(ctx,blend==0?nil:blend==1?blendAlpha:blendPlus,nil,0xffffffff);
    }
    public void Full(){draw(ctx,3,0);}
    public void Draw(P vertex,P indices,int count,int start=0,int offset=0){
        int stride=64,zero=0;setVB(ctx,0,1,&vertex,&stride,&zero);
        setIB(ctx,indices,42,0);indexed(ctx,count,start,offset);
    }
    public void Instances(P vertex,P indices,int count,P instances,int num,int stride=48,int start=0,int first=0){
        P* v=stackalloc P[2];v[0]=vertex;v[1]=instances;
        int* strides=stackalloc int[2];strides[0]=64;strides[1]=stride;
        int* offsets=stackalloc int[2];offsets[0]=offsets[1]=0;
        setVB(ctx,0,2,v,strides,offsets);setIB(ctx,indices,42,0);many(ctx,count,num,start,0,first);
    }
    public void Sprites(P instances,int num,int vertices=6,int stride=48,int first=0){
        int zero=0;setVB(ctx,0,1,&instances,&stride,&zero);
        multi(ctx,vertices,num,0,first);
    }
    public void ReadPixels(byte[] data){
        if(stage==null)stage=Surface(W,H,87,false,true);
        Fn<Set2>(ctx,47)(ctx,stage.tex,screen.tex);
        Sub r;Test(map(ctx,stage.tex,0,1,0,out r),"frame readback");
        if(r.pitch==W*4)Marshal.Copy(r.data,data,0,W*H*4);
        else for(int i=0;i<H;i++)Marshal.Copy(r.data+i*r.pitch,data,i*W*4,W*4);
        unmap(ctx,stage.tex,0);
    }
    public void WaitGpu(){
        Fn<Set>(ctx,28)(ctx,eventq);
        int hr;
        while((hr=poll(ctx,eventq,nil,0,0))==1)System.Threading.Thread.SpinWait(96);
        Test(hr,"completion");
    }
    bool pending;
    public void Previous(){
        if(chain==nil)return;
        if(pending){
            int h;
            while((h=poll(ctx,eventq,nil,0,0))==1)System.Threading.Thread.SpinWait(94);
            Test(h,"frame completion");pending=false;
            long* data=stackalloc long[2];long a=0,b=0;
            if(poll(ctx,frequency,(P)data,16,0)==0&&(*(int*)(data+1))==0&&data[0]>0&&
               poll(ctx,stampA,(P)(&a),8,0)==0&&poll(ctx,stampB,(P)(&b),8,0)==0&&b>a)
            {
                GPUSeconds=(double)(b-a)/data[0];
                if(markers!=null){
                    long prev=a;
                    for(int j=0;j<markers.Length;j++){
                        long sample=0;
                        if(poll(ctx,markers[j],(P)(&sample),8,0)==0&&sample>=prev){
                            stages[j]=(sample-prev)*1000.0/data[0];prev=sample;
                        }
                    }
                }
            }
        }
        Fn<Set>(ctx,27)(ctx,frequency);Fn<Set>(ctx,28)(ctx,stampA);
    }
    public void Present(){
        Fn<Set2>(ctx,47)(ctx,back,screen.tex);
        Fn<Set>(ctx,28)(ctx,stampB);Fn<Set>(ctx,28)(ctx,frequency);
        Fn<Set>(ctx,28)(ctx,eventq);
        Test(Fn<Swap>(chain,8)(chain,0,0),"present");
        pending=true;
    }
    public void Dispose(){
        for(int i=lifetime.Count-1;i>=0;i--)Marshal.Release(lifetime[i]);
        lifetime.Clear();Native.Drop(ref chain);Native.Drop(ref ctx);Native.Drop(ref dev);
    }
}