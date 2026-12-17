Texture2D<float4> Leaves: register(t5);
Texture2D<float4> Maple: register(t6);
Texture2D<float4> Pine: register(t7);
struct Branch {
    float4 p:TEXCOORD0;float4 n:TEXCOORD1;float4 col:TEXCOORD2;float4 uv:TEXCOORD3;
    float4 origin:TEXCOORD4;float4 tint:TEXCOORD5;float4 seed:TEXCOORD6;
};
struct Sprite{float4 origin:TEXCOORD0;float4 tint:TEXCOORD1;float4 seed:TEXCOORD2;};
struct Canopy {
    float4 pos:SV_Position;float3 p:TEXCOORD0;float4 normal:TEXCOORD1;
    float4 col:TEXCOORD2;float2 uv:TEXCOORD3;nointerpolation float type:TEXCOORD4;
};
float3 turn(float3 p,float a){
    float s,c;sincos(a,s,c);
    return float3(p.x*c-p.z*s,p.y,p.x*s+p.z*c);
}
Canopy Tree(Branch b){
    Canopy o;
    float3 p=b.origin.xyz+turn(b.p.xyz,b.tint.a)*b.origin.w;
    float leaf=b.p.w;
    float wave=sin(p.x*.248+TIME*1.89+p.z*.13);
    p.xz+=float2(.147,.081)*wave*ease(2,16,b.p.y)*b.origin.w;
    p.y+=leaf*.126*sin(TIME*3.172+p.x*.816+p.z*.6);
    float2 push=p.xz-BEAST.xz;
    float influence=ease(22,3,length(p-BEAST))*WIND*leaf;
    p.xz+=(push*.094+.15)*influence;
    float lod=ease(212,156,length(EYE-b.origin.xyz));
    o.p=p;o.pos=position(p);o.normal=float4(turn(b.n.xyz,b.tint.a),b.n.w);
    o.col=float4(b.col.rgb*lerp(1,b.tint.rgb,leaf),lod);
    o.uv=b.uv.xy;o.type=leaf;return o;
}
Canopy Stand(Sprite b,uint id:SV_VertexID){
    Canopy o;
    uint i=id%6;float2 q=float2(i==1||i==2||i==4,i==2||i==4||i==5);
    float s,c;sincos(b.tint.a+1.571*floor(id/6),s,c);
    float2 dir=float2(s,c);
    float tier=floor(id/6);
    float fir=b.seed.x-1;
    float3 p=b.origin.xyz;
    float distanceTo=length(p-EYE);
    float w=lerp(23,12.4,fir)*b.origin.w;
    float h=lerp(19.72,26,fir)*b.origin.w;
    float3 offset=float3(dir.x,0,dir.y)*(q.x-.5)*w+float3(0,h*q.y,0);
    if(b.seed.z==-1){
        // Shaded crown and two offset boughs. The trunk stays at its true base.
        float3 toEye=normalize(EYE-p);
        float3 right=normalize(cross(toEye,float3(0,1,0))+.00001);
        float3 high=normalize(cross(right,toEye));
        float3 up=normalize(lerp(float3(0,1,0),high,ease(.29,.84,abs(toEye.y))));
        float part=floor(id/6);
        float side=part==0?0:(part<2?-1:1);
        float turnOff=sin(b.tint.a*3.17+part*4);
        float span=part==0?.871:.566+.051*turnOff;
        float reach=part==0?1:.698+.084*turnOff;
        offset=right*((q.x-.5)*span+.228*side)*w+(1-reach)*h*float3(0,.617,0)+up*q.y*h*reach;
        offset+=toEye*side*.106*w+right*turnOff*.047*w*q.y;
        offset+=float3(0,-.97,0)*b.origin.w;
        if(part==2)q.x=1-q.x;
    }
    if(b.seed.z!=-1){
        float3 view=normalize(EYE-p);
        float3 across=normalize(cross(view,float3(0,1,0))+.00001);
        float3 high=normalize(cross(across,view));
        float3 rise=normalize(lerp(float3(0,1,0),high,ease(.36,.82,abs(view.y))));
        float k=b.seed.y*6.3+tier*2.387;
        float2 displacement=float2(sin(k),cos(k));
        float spread=sin(b.seed.w*37+tier*1.91);
        if(tier==2){
            float strength=ease(ULTRA*840+1340,ULTRA*320+842,distanceTo);
            float span=lerp(.738,.628,fir)*strength;
            float tilt=lerp(.97,.895,fir);
            offset=across*(q.x-.5)*w*span+rise*q.y*h*tilt+float3(0,h*.051,0);
            offset.xz+=.132*displacement*w*q.y;
        }else if(tier>=3){
            // Interlocking side crowns, and conifer boughs projecting out of
            // the central tiers. Rotate in depth to keep a volume from above.
            float f=ease(ULTRA*249+459,ULTRA*126+263,distanceTo);
            float layer=(tier-3)/3;
            float xsize=w*f*(.401+.065*spread-.088*fir);
            float ysize=h*(.401+.054*spread-.198*fir);
            float center=lerp(.541,.223,fir)+.38*layer;
            offset=rise*((q.y-.51)*ysize)+across*((q.x-.5)*xsize);
            offset+=float3(displacement.x*w*.232,h*center,displacement.y*w*.232);
        }else{
            offset.xz+=displacement*q.y*q.y*w*.067;
            offset.y+=h*(.072*b.seed.w-.043)*q.y;
        }
    }
    float wind=sin(p.x*.248+TIME*1.89+p.z*.13);
    offset.x+=q.y*wind*.27;
    float steep=ease(.46,.95,abs(LOOK.y));
    if(b.seed.z!=-1&&tier<2)offset.xz+=LOOK.xz*steep*(-q.y+.5)*h*.621;
    p+=offset;
    o.pos=position(p);o.p=p;
    o.normal=float4(normalize(float3(dir.x*(q.x-.5),q.y-.25,dir.y*(q.x-.5))+.013),.75);
    o.col=float4(b.tint.rgb*(b.seed.z==-1?.868:1),b.seed.z==-1?ease(154,211,distanceTo):1);
    o.uv=float2(q.x,1-q.y);o.type=b.seed.x+1;
    return o;
}
float4 leafSample(Canopy i){
    float4 a=1;
    [branch]if(i.type==1)a=Leaves.SampleBias(Clamp,i.uv,-.44);
    [branch]if(i.type==2)a=Maple.SampleBias(Clamp,i.uv,-.67);
    [branch]if(i.type==3)a=Pine.SampleBias(Clamp,i.uv,-.41);
    if(i.col.a<1)clip(i.col.a-igrain(i.pos.xy));
    if(C[18].x>.5&&PASS==0&&C[15].x<.5){
        float3 boom=BEAST-EYE;
        float t=sat(dot(boom,i.p-EYE)/max(.1,dot(boom,boom)));
        float radius=lerp(1.83,6.863,t);
        float d=distance(EYE+boom*t,i.p);
        float show=ease(.699,1.032,d/radius)*ease(1.35,3.54,distance(i.p,EYE));
        clip(show-igrain(i.pos.xy));
    }
    clip(a.a-(i.type==1?.354:.384));
    return a;
}
float4 Silhouette(Canopy i):SV_Target{return leafSample(i);}
float4 Autumn(Canopy i):SV_Target{
    float4 leaf=leafSample(i);
    float3 n=normalize(i.normal.xyz);
    if(i.type>=2){
        float2 dome=float2(i.uv.x-.5,.381-i.uv.y)*1.96;
        float3 side=normalize(cross(normalize(EYE-i.p),float3(0,1,0))+.00001);
        float3 domeN=side*dome.x+float3(0,1,0)*dome.y+normalize(EYE-i.p)*sqrt(sat(1-dot(dome,dome)));
        n=normalize(lerp(n,domeN,i.type==2?.72:.43)+.64*float3(leaf.g-.5,leaf.r-.5,leaf.r-.543));
    }
    float dist=length(EYE-i.p);
    float3 eye=normalize(EYE-i.p);
    float sh=dist<2691?sunShadow(i.p,n):.812;
    float passage=canopyLight(i.p);
    sh*=.41+.59*passage;
    float3 sun=float3(2.57,1.68,.84);
    float3 skyColor=float3(.398,.43,.54)*(.61+.5*sat(n.y*.67+.45));
    float3 base=sqr(i.col.rgb);
    if(i.type<.5){
        float4 bark=field(float2(i.uv.x*1.46,i.p.y*.053)+i.p.z*.012);
        float l=.89+.78*(bark.g-.47)+.39*(bark.b-.48)-.34*ease(.078,.018,abs(bark.x-.44));
        n=normalize(n+(bark.rgb-.5)*.36);
        float3 c=base*l*(skyColor*.73+sun*sat(dot(n,SUN))*sh);
        return float4(c,1);
    }
    float h=sat(1-i.uv.y);
    float light=leaf.r;
    float3 tint=base*(.392+light*.77);
    tint.g*=.45+leaf.g*1.25;
    float back=pow(sat(dot(-eye,SUN)),5);
    float ndl=sat(.55*dot(n,SUN)+.47);
    float3 direct=sun*(.21+ndl*.68+back*.31);
    float through=sat(dot(-n,SUN)*.41+.47);
    float red=ease(.18,.73,base.r-base.g);
    float3 warmth=lerp(float3(.115,.154,.048),float3(.573,.134,.017),red);
    float3 c=tint*(skyColor*(.73+.61*i.normal.w)+direct*sh);
    c+=warmth*(.11+back*.52+through*.31)*sh*light*light;
    c*=.39+.769*light;
    c+=warmth*(.142+.27*back)*pow(light,3)*(.38+red);
    if(i.type>1.5){
        c*=.46+.59*h;
        c=lerp(float3(.037,.021,.017)*(.514+sh*.72),c,ease(.15,.62,leaf.b));
    }
    float fire=pow(back,1.78)*ease(.318,.91,light);
    float rim=pow(sat(1-abs(dot(n,eye))),3.1);
    float3 transmission=lerp(float3(.281,.394,.073),float3(1.213,.24,.018),red);
    c+=transmission*(.66*fire+.19*rim)*sh;
    c+=warmth*light*light*(.093+.41*fire)*(.27+sh);
    if(i.type==3){
        float layer=sin(i.uv.y*86+leaf.g*4.31)*.5+.5;
        c*=.82+.26*layer;
        c+=float3(.033,.063,.044)*(.214+.782*light)*h;
        c=lerp(c,float3(.67,.778,.89)*(.14+sh*.62),ease(614,938,i.p.y)*ease(.381,.996,h+light*.26));
    }
    return float4(c,1);
}