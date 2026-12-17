float4 Test(Quad i):SV_Target{
 float2 p=i.uv*float2(1.778,1);float sun=length(p-float2(1.24,.51));
 float3 c=lerp(float3(.95,.76,.54),float3(.18,.36,.49),pow(abs(i.uv.y-.62)*1.48,.72));
 c+=float3(.62,.42,.18)*exp(-sun*5.6)+smoothstep(.03,.023,sun);
 if(i.uv.y>.62)c=lerp(c,c*float3(.31,.53,.67),smoothstep(.62,.94,i.uv.y));
 return float4(c,1);
}