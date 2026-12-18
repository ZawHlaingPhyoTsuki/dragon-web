Texture2D<float4> Letters : register(t8);
float4 Title(Quad i):SV_Target{
    return Letters.SampleLevel(Clamp,i.uv,0);
}
float4 Caption(Quad i):SV_Target{
    float2 xy=(i.uv*float2(1920,1080)-float2(540,864+C[0].y))/float2(840,179);
    float4 ink=Letters.SampleLevel(Clamp,xy,0);
    return float4(ink.rgb,ink.a*C[0].x);
}
float4 Mist(Quad i):SV_Target{
    float f=C[0].x;
    float u=dot(i.uv-.5,i.uv-.5);
    float fog=Field.SampleLevel(Repeat,i.uv*float2(.21,.128)+.088*C[0].z,0).r;
    float3 color=lerp(float3(.391,.593,.636),float3(.971,.846,.633),saturate(.33+.48*i.uv.x+.76*(fog-.45)-u*.6));
    return float4(color,saturate(f+(fog-.43+u)*f*(1-f)));
}