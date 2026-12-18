struct WyrmV{float4 p:TEXCOORD0;float4 n:TEXCOORD1;float4 col:TEXCOORD2;float4 uv:TEXCOORD3;};
struct ScaleV{
    float4 pos:SV_Position;float3 p:TEXCOORD0;float4 n:TEXCOORD1;float4 tint:TEXCOORD2;
    float4 uv:TEXCOORD3;nointerpolation float mat:TEXCOORD4;float3 local:TEXCOORD5;
};
float3 bodyDir(float3 v){return v.x*C[16].xyz+v.y*C[17].xyz+v.z*AHEAD;}
ScaleV Crown(WyrmV v){
    ScaleV a;
    a.p=BEAST+bodyDir(v.p.xyz);a.pos=position(a.p);a.n=float4(bodyDir(v.n.xyz),v.n.w);
    a.tint=v.col;a.uv=v.uv;a.mat=v.p.w;a.local=v.p.xyz;
    return a;
}
float4 Enamel(ScaleV i):SV_Target{
    float3 n=normalize(i.n.xyz);
    float3 v=normalize(EYE-i.p);float3 l=SUN;
    float mat=i.mat;
    float2 uv=i.uv.xy;
    float3 p=i.local;
    float3 base=sqr(i.tint.rgb);
    float gloss=21,hard=.27,metal=.13,trans=0,edge=0,light=0;
    float4 grain=field((p.xz+p.y*float2(.826,-.329))*.131);
    float3 pShift=bodyDir(grain.rgb-.5);
    float3 subsurface=0;
    float forward=sat(dot(-v,l));
    float membrane=0;
    float4 skinDetail=field(uv*float2(2.58,.896)+grain.b*.009);
    if(mat==20){
        float2 u=uv*float2(26,19);
        if(i.tint.a==1)u=float2(uv.x*36.,uv.y*5.68);
        if(i.tint.a==2)u=uv*i.uv.zw*7.37;
        if(i.tint.a==3)u=float2(uv.x*32,uv.y*6);
        if(i.tint.a==0)u=lerp(u,float2(p.x*7.2,p.y*6.28),ease(.311,.484,abs(uv.y-.5)));
        float rid=floor(u.y);
        u.x+=.5*frac(rid*.5)*2;
        float2 s=frac(u)-.5;
        float ring=length(float2(s.x*.952,(s.y+.172*s.x*s.x)*1.047));
        float enamel=ease(.31,.47,ring)*ease(.51,.447,ring);
        float scaleLip=ease(.11,.48,s.y)*enamel;
        base*=.76+.21*skinDetail.g;
        base=lerp(base,float3(.126,.388,.342),.18*ease(-.14,.45,s.y));
        base+=float3(.245,.139,.044)*scaleLip;
        float rim=ease(.42,.52,ring);
        float crack=ease(.254,.461,abs(s.x))*ease(-.34,.32,s.y);
        float a=.77+grain.b*.51-rim*.44-crack*.12;
        float lap=ease(-.251,.37,s.y)*ease(.488,.268,abs(s.x));
        base*=a*(.794+.31*lap);
        base+=float3(.027,.072,.049)*lap;
        n=normalize(n+bodyDir(float3(s.x,.18*s.x,s.y)*.39)+pShift*.135);
        gloss=42;hard=.51;
        n=normalize(n+bodyDir(float3(s.x,.047,s.y))*(.39*scaleLip+.143));
        edge=.34*ease(.28,.44,ring)*(1-rim);
    }
    if(mat==21){
        float groove=abs(frac(uv.x*9+sin(uv.y*13)*.27)-.5);
        float rim=ease(.13,.29,abs(uv.y-.5));
        base=lerp(base,base*.52+float3(.047,.201,.166),grain.x*.66);
        base*=.71+.51*grain.z+.28*rim;
        edge=ease(.84,1,uv.y)*.73+.36*ease(.431,.5,groove);
        float bevel=ease(.571,.945,uv.y)*ease(.996,.82,uv.y);
        base*=.79+.261*skinDetail.g;
        base+=float3(.016,.086,.077)*bevel;
        base+=float3(.276,.136,.031)*ease(.845,.954,uv.y)*ease(.999,.962,uv.y);
        edge+=.187*bevel;
        hard=.642;gloss=63;metal=.54;
    }
    if(mat==22){
        float a=uv.x, q=uv.y, f=frac(a),f0=abs(f-.5)*2;
        float4 skin=field(float2(a*.17,q*.56)+grain.r*.047);
        float vein=abs(frac(a*16+1.82*skin.r+sin(q*8+a)*.36)-.5);
        float trace=ease(.47,.497,vein)*ease(.31,.78,skin.g);
        float stria=cos((q+.032*skin.r)*157+cos(a*7.7));
        float rim=ease(.73,1,f0);
        float band=q+.079*cos(a*6.283)+.035*(skin.r-.5)+.025*sin(a*16.7);
        float3 blue=lerp(float3(.008,.045,.092),float3(.026,.298,.264),sat(q+.26*skin.g-.45*rim));
        float3 copper=lerp(float3(.231,.037,.015),float3(.698,.236,.042),sat(1.436*q-.244+.39*(skin.r-.5)));
        float region=ease(.36,.65,a+skin.r*.21)*ease(.165,.45,q);
        base=lerp(blue,copper,region*.95);
        float ink=ease(.689,.727,band)*ease(.931,.853,band);
        float gold=ease(.016,.002,abs(band-.692))+ease(.011,.002,abs(band-.91));
        base=lerp(base,blue*.55,ink*.94);
        base=lerp(base,float3(.874,.54,.169),sat(gold)*.72);
        float o=length(float2((f-.5)*1.22,(q-.735)*2.37));
        float scaleMark=ease(.151,.109,o)*ease(.052,.108,o);
        base=lerp(base,float3(.762,.452,.114),.83*scaleMark);
        base=lerp(base,float3(.084,.462,.404),ease(.089,.071,o));
        base=lerp(base,blue*.45,ease(.856,.988,q));
        base*=.662+.59*skin.g-.34*rim-.31*trace+.062*stria;
        float bristle=abs(frac(a*45+3*sin(q*2+a)+skin.r*1.92)-.5);
        base*=1-.34*ease(.349,.48,bristle)*ease(.15,.31,q)*ease(.88,.68,q);
        float bal=field(uv*float2(.21,.92)+skin.r*.08).g;
        float cells=ease(.058,.005,abs(bal-.43+skin.b*.08));
        base*=.728+.34*bal+.18*grain.x-.19*cells;
        float freckles=ease(.695,.748,grain.b)*ease(.22,.5,q)*ease(.94,.86,q);
        base=lerp(base,float3(.982,.621,.171),freckles*.46);
        base=lerp(base,float3(.031,.022,.019),ease(.945,1,f0));
        n=normalize(n+pShift*.13);
        // Pigment runs down the tensile cords. Each translucent cell has
        // a thin corona, branched capillaries and a scalloped golden selvedge.
        float core=ease(.049,.318,q)*ease(.978,.899,q)*ease(.95,.22,f0);
        float2 cellUv=float2((a-.5)*7.19,q*8.7);
        cellUv+=.32*float2(sin(q*21.4+a*2.14),sin(a*14.21-q*4.2))+.54*skin.rg;
        float2 hcell=frac(cellUv)-.5;
        float t1=abs(frac(cellUv.x+.31*abs(hcell.y))-.5);
        float t2=abs(frac(cellUv.y+.43*hcell.x)-.5);
        float vein2=ease(.384,.477,max(t1,t2))*ease(.19,.603,skinDetail.g);
        float spiral=abs(frac(a*3.1+.44*sin(q*4.2-a*3.1)+skin.r*.38)-.5);
        float branches=ease(.436,.496,spiral)*ease(.524,.113,q);
        float thin=ease(.194,.734,q+.24*(skin.b-.5));
        float3 inkBlue=float3(.005,.042,.069);
        base=lerp(base,inkBlue,branches*.73+vein2*.22);
        base=lerp(base,float3(.984,.248,.028),core*thin*(1-ink)*.42);
        float mark=ease(.113,.089,abs(spiral-.262))*ease(.688,.792,q)*ease(.923,.817,q);
        float chips=ease(.831,.93,skinDetail.b+.14*skin.g);
        float thread=ease(.036,.004,abs(o-.194))*ease(.54,.7,q);
        edge=gold*.61+thread*.65+.582*ease(.897,1,q)+mark*.21;
        base+=float3(.531,.331,.105)*(chips*.47+edge*.23)*ease(.12,.62,q);
        base+=float3(.032,.078,.092)*ink;
        float3 warp=bodyDir(float3(.13*(skinDetail.x-.5),.04*stria,.106*(skinDetail.y-.5)));
        n=normalize(n+warp+bodyDir(float3(.117*hcell.x,0,.082*hcell.y))*core);
        trans=.41*(1-.95*rim)*ease(.04,.43,q);gloss=21;hard=.146;metal=.093;
        membrane=(.43+.74*thin)*(.34+.8*core)*(1-.81*rim)*ease(.061,.303,q);
        float thickness=(1-.81*trace)*(1-.53*vein2)*(1-.65*branches);
        float3 blood=lerp(float3(.988,.263,.018),float3(.039,.237,.274),sat(ink+ease(.37,.13,q)));
        subsurface=blood*thickness*membrane*(.129+.91*pow(forward,3.25));
        subsurface+=float3(.94,.503,.051)*(edge+.216*scaleMark)*(.27+.36*pow(forward,5));
        edge=.81*gold+.53*ease(.89,1,q);
    }
    if(mat==23||mat==24){
        float flutes=cos(uv.x*136+5.1*grain.g);
        float rings=cos(uv.y*104+grain.g*2.35);
        base*=.691+.36*grain.g+.073*flutes+.049*rings;
        base=lerp(base,base*float3(.63,.427,.28),ease(.29,.061,uv.y)*.744);
        base*=.89+.18*ease(.23,.58,grain.z);
        hard=mat==24?.88:.43;metal=mat==24?.92:.43;gloss=59;
        n=normalize(n+pShift*.075);
    }
    if(mat==25||mat==28){
        hard=.075;metal=0;trans=.36;
        float symbol=abs(abs(uv.x-.5)+abs(uv.y-.44)*.56-.21);
        if(mat==25&&i.tint.r>.58&&p.z<0)base=lerp(base,float3(1,.58,.115),ease(.018,.006,symbol));
        base*=.81+.35*grain.z;
        light=.19;
    }
    if(mat==26){hard=.12;gloss=21;}
    if(mat==27){light=.51;gloss=65;hard=.83;}
    if(mat==29){
        base=lerp(float3(.018,.039,.102),float3(.039,.304,.263),ease(.076,.634,uv.y));
        float v=uv.y+.119*sin(uv.x*25);
        base=lerp(base,float3(.684,.254,.041),ease(.58,.71,v)*ease(1.05,.91,v));
        float shafts=abs(frac(uv.x*15.2+sin(uv.y*4.36)*.32)-.5);
        float serration=cos(uv.x*73.32+uv.y*8+grain.r*2);
        base*=.661+.49*grain.g+.071*serration-.45*ease(.391,.475,shafts);
        float margin=ease(.934,.99,uv.y)+ease(.141,.012,abs(v-.624))*.516;
        base=lerp(base,float3(.64,.356,.069),sat(margin));
        n=normalize(n+bodyDir(float3(serration*.13,0,(shafts-.25)*.63)));
        float vane=ease(.67,.37,v)*ease(.04,.26,v);
        base=lerp(base,float3(.017,.146,.146)*(.37+.82*grain.b),vane*.51);
        trans=.218;edge=.057+margin*.26;hard=.136;
    }
    if(mat==30){
        float lip=ease(.29,.47,abs(uv.x-.5));
        base=lerp(float3(.102,.46,.376),float3(1,.472,.044),ease(.26,.84,uv.y));
        base=lerp(base,float3(.886,.591,.193),lip);
        hard=.32;trans=.79;gloss=38;edge=lip*.73+.74*uv.y;
        subsurface=float3(.861,.506,.167)*.193*uv.y;
    }
    float ao=i.n.w;
    float sh=sunShadow(i.p,n);
    float ndl=dot(n,l);
    float facing=sat((mat==22||mat==29)?abs(dot(n,v)):dot(n,v));
    float fres=pow(1-facing,3.7);
    float3 sun=float3(3.283,2.127,1.143);
    float3 ambience=lerp(float3(.233,.18,.143),float3(.451,.656,.829),sat(.46+.54*n.y));
    float3 color=base*(ao*ambience+sh*sun*(sat((ndl+.186)*.866)+trans*(.29+abs(ndl)))+light);
    float3 h=normalize(v+l);
    float sheen=pow(sat(dot(n,h)),gloss);
    color+=lerp(float3(.854,.905,1),base,metal)*(sheen*hard*sun*sh+fres*hard*float3(.28,.44,.55));
    color+=float3(.957,.571,.163)*edge*(.071+.261*sh);
    color+=float3(1,.72,.34)*pow(1-facing,3)*(.044+.47*sat(ndl+.14))*sh;
    float skyRim=pow(1-facing,3.9)*ease(-.59,.78,n.y);
    color+=skyRim*lerp(float3(.054,.118,.131),float3(.088,.142,.178),ease(108,6,BEAST.y))*(1-sh);
    float sunSide=sat(.54+dot(n,SUN)*.74);
    float wetland=ease(922,998,BEAST.z)*ease(1694,1493,BEAST.z)*ease(97,31,BEAST.y);
    float3 rimGold=lerp(float3(1.633,.764,.168),float3(.18,.786,1.016),wetland);
    if(mat==20||mat==21){
        float3 r=reflect(-v,n);
        float facingSky=ease(-.09,.37,r.y);
        float jewel=.5+.5*cos(8.51*facing+2.771*n.y+grain.z*.71);
        float3 sheenTint=lerp(float3(.061,.096,.26),float3(.021,.247,.201),jewel);
        float roughness=.68+.45*grain.y;
        color*=.877+.096*skinDetail.r;
        color+=sheenTint*(.209+.77*fres)*(.39+.71*facingSky)*ao*roughness;
        color+=skyBase(r)*(.027+.093*fres)*facingSky*(.23+.69*sh)*ao;
        float glossEdge=pow(sat(dot(n,h)),94)*sh;
        color+=float3(1.31,.718,.29)*glossEdge*roughness;
        float backRim=pow(1-facing,2.7)*(.26+.75*forward);
        color+=rimGold*backRim*(.42+sunSide)*(.122+.79*sh);
        color+=float3(.028,.116,.093)*edge*(.68+.39*sh);
    }
    if(mat==23||mat==24||mat==29||mat==30)color+=rimGold*(.09+.49*sh)*(.18+.92*sunSide)*(.25*edge+fres)*(mat==29?.223:1);
    if(mat==29)color*=float3(.754,.872,.863);
    color+=subsurface*(.36+.844*sh);
    if(mat==22)color+=membrane*float3(.021,.064,.099)*wetland+rimGold*.162*fres*(.86+.45*sh);
    return float4(color,.5625);
}