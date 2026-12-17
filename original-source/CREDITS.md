# Credits

All environment, creature, animation, design and sound content in this project is original work created for Above the Forgotten Kingdom. The Reedcrown, its hooded rider, landscape, buildings, wildlife, surface patterns, interface, rig and flight path were built for this project. The loading image is frame 6 from the game's own renderer. The score *Where the River Rises* and all sound effects were synthesized locally from the included source. No external art, recordings, music samples, fonts, packages or libraries were downloaded or bundled.

The second edition keeps the original hooded rider and adds wind bells, trail and bridge ornaments, scale and membrane details, new flight dynamics, camera tracking, and new shader and audio work. These additions were authored in this folder. Both editions used **0 bytes** of downloaded assets or libraries. The comparison plates use frames from the two local builds.

## Platform dependencies

This build uses the existing Windows installation. These components are provided under the user's [Microsoft Windows licence](https://www.microsoft.com/useterms) and are not bundled here.

- [.NET Framework](https://learn.microsoft.com/dotnet/framework/) including Microsoft.CSharp, System, System.Core, System.Drawing, System.Numerics and Windows Forms
- [Windows PowerShell](https://learn.microsoft.com/powershell/) for the local build
- [Direct3D 11 and DXGI](https://learn.microsoft.com/windows/win32/direct3d11/), [HLSL compiler](https://learn.microsoft.com/windows/win32/direct3dhlsl/d3dcompile)
- [Windows Media Foundation](https://learn.microsoft.com/windows/win32/medfound/microsoft-media-foundation-sdk) including the in-box AVC and AAC codecs, [Sink Writer](https://learn.microsoft.com/windows/win32/medfound/sink-writer) and [Source Reader](https://learn.microsoft.com/windows/win32/medfound/source-reader)
- [Windows Performance Data Helper](https://learn.microsoft.com/windows/win32/perfctrs/using-the-pdh-functions-to-consume-counter-data), Windows core APIs and GDI+
- [XInput](https://learn.microsoft.com/windows/win32/xinput/xinput-game-controller-apis) for gamepad input and [WinMM waveform audio](https://learn.microsoft.com/windows/win32/multimedia/waveform-audio) for playback
- The installed [Constantia](https://learn.microsoft.com/typography/font-list/constantia) and [Segoe UI](https://learn.microsoft.com/typography/font-list/segoe-ui) typefaces for the interface. The fonts stay on the host and are covered by the [Microsoft font licence terms](https://learn.microsoft.com/typography/fonts/font-faq).

The Media Foundation bindings use Microsoft's published [media type identifiers](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/um/mfapi.h) and [writer interface](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/um/mfreadwrite.h). No SDK files are distributed.
