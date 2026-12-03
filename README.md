# Gigabyte Radeon RX 7000 RGB for SignalRGB

The plugin controls the card directly over the AMD GPU lighting bus so no need for workarounds with openrgb

## Features

- Place the GPU on your SignalRGB layout. Its lighting follows the color at that point on the canvas.
- Choose **Slow**, **Medium**, or **Fast** for onboard animations. Breathing and Wave also have a color picker.
- Run onboard effects without streaming every frame over the GPU bus.
- Recover from a missed canvas update by sampling the latest color on retry.

## Requirements

- SignalRGB on Windows with AMD GPU bus access. The plugin was developed with SignalRGB 2.5.86.
- A Gigabyte card listed below. Close OpenRGB and RGB Fusion while SignalRGB controls the lighting.

## Installation

1. Open the [plugin file](./Gigabyte_RX_7900_XTX_Gaming_OC.js) on GitHub and click **Download raw file**.
2. In File Explorer, open your **Documents** folder and copy the downloaded `.js` file into `WhirlwindFX\Plugins`.
3. Quit SignalRGB from the Windows system tray and reopen it.

## Supported cards

| Gigabyte model | Verification |
| --- | --- |
| RX 7900 XTX GAMING OC 24G | Lighting confirmed on hardware |
| RX 7900 XTX AORUS ELITE 24G | Simulated detection and lighting commands |
| RX 7900 XT GAMING OC 20G | Simulated detection and lighting commands |
| RX 7900 GRE GAMING OC 16G | Simulated detection and lighting commands |
| RX 7800 XT GAMING OC 16G | Simulated detection and lighting commands |
| RX 7700 XT GAMING OC 12G | Simulated detection and lighting commands |
| RX 7600 XT GAMING OC 16G | Simulated detection and lighting commands |
| RX 7600 GAMING OC 8G (two board IDs) | Simulated detection and lighting commands |

The plugin checks the card’s PCI IDs and the lighting controller’s response before enabling control. Board mappings come from the [OpenRGB Gigabyte Fusion 2 detector](https://github.com/CalcProgrammer1/OpenRGB/blob/master/Controllers/GigabyteRGBFusion2GPUController/GigabyteRGBFusion2GPUControllerDetect.cpp)
