// Controller protocol reference: OpenRGB/Controllers/GigabyteRGBFusion2GPUController.
export function Name() { return "Gigabyte Radeon RX 7000 Series"; }
export function Publisher() { return "Community"; }
export function Type() { return "SMBUS"; }
export function DeviceType() { return "gpu"; }
export function Size() { return [5, 3]; }
export function LedNames() { return ["Top left", "Center", "Top right", "Bottom left", "Bottom right"]; }
export function LedPositions() { return zonePositions; }
export function ConflictingProcesses() { return ["OpenRGB.exe", "RGBFusion.exe"]; }

// OpenRGB GigabyteRGBFusion2GPUControllerDetect.cpp and pci_ids/pci_ids.h.
const boards = [
    {gpu: 0x7480, board: 0x240b, address: 0x55, name: "Gigabyte RX 7600 GAMING OC 8G"},
    {gpu: 0x7480, board: 0x242b, address: 0x55, name: "Gigabyte RX 7600 GAMING OC 8G"},
    {gpu: 0x7480, board: 0x2418, address: 0x55, name: "Gigabyte RX 7600 XT GAMING OC 16G"},
    {gpu: 0x747e, board: 0x2414, address: 0x62, name: "Gigabyte RX 7700 XT GAMING OC 12G"},
    {gpu: 0x747e, board: 0x2413, address: 0x62, name: "Gigabyte RX 7800 XT GAMING OC 16G"},
    {gpu: 0x744c, board: 0x2410, address: 0x62, name: "Gigabyte RX 7900 GRE GAMING OC 16G"},
    {gpu: 0x744c, board: 0x240c, address: 0x62, name: "Gigabyte RX 7900 XT GAMING OC 20G"},
    {gpu: 0x744c, board: 0x240e, address: 0x62, name: "Gigabyte RX 7900 XTX GAMING OC 24G"},
    {gpu: 0x744c, board: 0x240d, address: 0x71, name: "Gigabyte AORUS RX 7900 XTX ELITE 24G"},
];

function findBoard(adapter) {
    const gpu = adapter.Product();
    const board = adapter.SubDevice();
    return boards.find(entry => entry.gpu === gpu && entry.board === board);
}
const zonePositions = [[0, 0], [2, 1], [4, 0], [0, 2], [4, 2]];
const canvasMode = 1;
const breathingMode = 2;
const rainbowMode = 3;
const waveMode = 7;
let activeMode, activeSpeed, lastColors;
let nextFrame = 0;
let writeFailures = 0;
let lastCanvasWrite = 0;

export function ControllableParameters() {
    return [
        {property: "gpuEffect", group: "lighting", label: "Lighting Mode", type: "combobox",
         values: ["Canvas", "Rainbow Cycle", "Breathing", "Wave"], default: "Canvas"},
        {property: "gpuZones", group: "lighting", label: "Canvas Zone Mapping", type: "combobox",
         values: ["Blended", "Split", "2D Zones"], default: "Blended"},
        {property: "gpuSpeed", group: "lighting", label: "Hardware Animation Speed", type: "combobox",
         values: ["Slow", "Medium", "Fast"], default: "Medium"},
        {property: "gpuTint", group: "lighting", label: "Breathing / Wave Color", type: "color",
         min: "0", max: "360", default: "#009bde"},
    ];
}

export function Scan(adapter) {
    if (!adapter.IsAMDGpuBus() || adapter.Vendor() !== 0x1002 || adapter.SubVendor() !== 0x1458) {
        return [];
    }
    const board = findBoard(adapter);
    if (!board) return [];
    const address = board.address;

    const status = adapter.WriteBlockWithoutRegister(address, 8, [0xab, 0, 0, 0, 0, 0, 0, 0]);
    if (status < 0) return [];
    const reply = adapter.ReadBlockWithoutRegister(address, 4);
    const bytes = reply && reply[1];
    if (!bytes || reply[0] < 0 || bytes.length !== 4 || bytes[0] !== 0xab ||
        (bytes[1] === 0xab && bytes[2] === 0xab && bytes[3] === 0xab)) {
        adapter.log(board.name + " matched PCI IDs but failed the Fusion 2 controller probe.", {toFile: true});
        return [];
    }
    return [address];
}

export function Initialize() {
    const board = findBoard(bus);
    if (board) device.setName(board.name);
    activeMode = undefined;
    activeSpeed = undefined;
    lastColors = [];
    nextFrame = 0;
    writeFailures = 0;
    lastCanvasWrite = 0;
}

function applyLighting(mode, speed, colors) {
    if (activeMode !== mode || activeSpeed !== speed) {
        // A partial mode change invalidates the cache, including on a switch back.
        activeMode = undefined;
        lastColors = [];
        for (let zone = 1; zone <= 5; zone++) {
            if (bus.WriteBlockWithoutRegister(8, [0x88, mode, speed, 0x63, 0, zone, 0, 0]) < 0) return false;
        }
        activeMode = mode;
        activeSpeed = speed;
    }
    if (mode === rainbowMode) return true;
    // The first two zones share a packet. Send the others only when they change.
    const packets = [];
    if (colors[0] !== lastColors[0] || colors[1] !== lastColors[1]) {
        packets.push([0xb0, mode, ...channels(colors[0]), ...channels(colors[1])]);
    }
    if (colors[2] !== lastColors[2]) packets.push([0xb1, mode, ...channels(colors[2]), 0, 0, 0]);
    for (let i = 3; i < 5; i++) {
        if (colors[i] !== lastColors[i]) packets.push([0x40, ...channels(colors[i]), i + 1, 0, 0, 0]);
    }
    for (const packet of packets) {
        if (bus.WriteBlockWithoutRegister(8, packet) < 0) {
            lastColors = [];
            return false;
        }
    }
    lastColors = colors;
    return true;
}

function channels(color) {
    return [color >> 16, (color >> 8) & 255, color & 255];
}

function canvasColor(x, y) {
    const rgb = device.color(x, y);
    return (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
}

function smallChange(color, previous) {
    return previous !== undefined && Math.abs((color >> 16) - (previous >> 16)) <= 1 &&
        Math.abs(((color >> 8) & 255) - ((previous >> 8) & 255)) <= 1 &&
        Math.abs((color & 255) - (previous & 255)) <= 1;
}

export function Render() {
    const now = Date.now();
    // A backward system-clock adjustment must not suspend the render loop.
    if (now < nextFrame && nextFrame - now <= 1000) return;
    let mode = canvasMode;
    if (gpuEffect === "Rainbow Cycle") mode = rainbowMode;
    if (gpuEffect === "Breathing") mode = breathingMode;
    if (gpuEffect === "Wave") mode = waveMode;

    let speed = 0;
    let colors;
    const mapping = typeof gpuZones === "undefined" ? "Blended" : gpuZones;
    if (mode === canvasMode && mapping === "2D Zones") {
        colors = zonePositions.map(([x, y]) => canvasColor(x, y));
    } else if (mode === canvasMode) {
        const left = canvasColor(0, 0);
        const right = canvasColor(4, 0);
        if (mapping === "Split") {
            colors = [left, right, right, left, right];
        } else {
            const rgb = channels(left);
            const other = channels(right);
            const blend = rgb.map((value, i) => Math.round((value + other[i]) / 2));
            colors = Array(5).fill((blend[0] << 16) | (blend[1] << 8) | blend[2]);
        }
    } else {
        speed = gpuSpeed === "Fast" ? 5 : gpuSpeed === "Slow" ? 0 : 2;
        colors = Array(5).fill(mode === rainbowMode ? 0 : parseInt(gpuTint.slice(1), 16));
    }

    // Hardware effects animate autonomously. Poll their controls four times a second.
    const interval = mode === canvasMode ? 40 : 250;
    // During a slow fade, coalesce one-step RGB changes for at most two frames.
    // Compare with the last delivered color, so small steps still accumulate.
    const tinyStep = mode === canvasMode && activeMode === canvasMode &&
        colors.every((color, i) => smallChange(color, lastColors[i]));
    const age = now - lastCanvasWrite;
    const defer = tinyStep && age >= 0 && age < 80;
    const changed = activeMode !== mode || colors.some((color, i) => color !== lastColors[i]);
    const applied = defer || applyLighting(mode, speed, colors);
    const finished = Date.now();
    if (mode === canvasMode && applied && changed && !defer) lastCanvasWrite = finished;
    if (!applied) {
        writeFailures++;
        if (writeFailures === 1) bus.log("GPU lighting write failed; retrying.", {toFile: true});
        nextFrame = finished + Math.min(1000, 40 * Math.pow(2, Math.min(writeFailures - 1, 5)));
        return;
    }
    if (writeFailures) {
        bus.log("GPU lighting recovered after " + writeFailures + " failed update(s).", {toFile: true});
        writeFailures = 0;
    }
    // Anchor to the target cadence so late callbacks do not accumulate drift.
    // Skip expired frames after a stall; always sample the latest canvas color.
    const delay = now - nextFrame;
    const anchor = delay >= 0 && delay < interval ? nextFrame : now;
    nextFrame = anchor + interval;
    if (nextFrame <= finished) nextFrame = finished + interval;
}

export function Shutdown() {
    applyLighting(canvasMode, 0, Array(5).fill(0));
}
