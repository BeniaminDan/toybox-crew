// Where the crew works. Each place is one big site laid out in zones, the way a real one is:
// a yard of pallets where deliveries arrive, a spot for tea breaks, and open ground in the
// middle to build on. Sizes are metres; a builder is about 0.8 m to the top of his hat.
//   plot      radius of the ground drawn
//   walk      radius the crew can walk
//   room      how far from the middle builds may go
//   frame     half the width the camera keeps in view when close
//   pallets   [x, z, turn], the first `yard` of them where deliveries land
//   delivery  how blocks arrive: a lorry on the road, a toy truck, or a balloon
//   tea       where the crew sits for tea: [x, z], in front of the hut, mug or tree
//   ladders   where the two ladders lie to start with, side by side: [x, z, turn] each
//   barrow    where the wheelbarrow is parked to start with: [x, z, turn]

const ACROSS = 1.35; // metres between pallet middles in a yard, side to side
const DEEP = 1.2; // and front to back: room for a builder to walk between

// Pallets in rows round a middle point, turned by `turn`.
function yard(x, z, turn, cols, rows) {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const list = [];
    for (let row = 0; row < rows; row++)
        for (let col = 0; col < cols; col++) {
            const lx = (col - (cols - 1) / 2) * ACROSS;
            const lz = (row - (rows - 1) / 2) * DEEP;
            list.push([x + lx * c + lz * s, z - lx * s + lz * c, turn]);
        }
    return list;
}

export const PLACES = {
    site: {
        name: "Building site",
        sky: "#f3e9d6",
        ground: "#e6d3ad",
        ring: "#c9d9a0", // grass round the plot
        shadow: "#d6c29a",
        edge: Infinity, // ground goes on for ever
        plot: 6.6,
        walk: 6.9,
        frame: 3.8,
        room: 5.1,
        pallets: [...yard(0.6, 5.0, 0, 4, 2), ...yard(-4.3, -3.4, 0.75, 2, 1), ...yard(4.6, -2.2, -0.6, 1, 2)],
        yard: 8,
        lost: 8.5, // blocks further out than this are gone (a new one is delivered)
        blocks: "crate",
        view: { yaw: 0.7, pitch: 0.62 },
        delivery: { kind: "lorry", road: 7.7 },
        tea: [-3.8, 1.8],
        ladders: [
            [-4.4, 0.2, 1.2],
            [-4.27, -0.13, 1.2],
        ],
        barrow: [3.2, -4.9, 0.5],
        props: ["hut", "cones", "road"],
    },
    table: {
        name: "Toy table",
        sky: "#efe4f4",
        ground: "#e7c48f", // the tabletop
        ring: "#d4a86c",
        shadow: "#d2ad78",
        edge: 5.7, // the table's edge: blocks pushed off fall to the floor
        plot: 5.7,
        walk: 5.5,
        frame: 3.4,
        room: 4.4,
        pallets: [...yard(-3.3, 1.2, 0.35, 2, 2), ...yard(2.4, -3.3, -0.5, 2, 2)],
        yard: 4,
        lost: 6,
        blocks: "toy",
        view: { yaw: 0.5, pitch: 0.78 },
        delivery: { kind: "toy", home: [1.6, 4.8] },
        tea: [2.6, 2.1],
        ladders: [
            [3.7, -0.7, 0.4],
            [4.02, -0.84, 0.4],
        ],
        barrow: [-1.6, 3.4, 2.4],
        props: ["mug", "pencils", "rubber"],
    },
    island: {
        name: "Sky island",
        sky: "#cfe8f3",
        ground: "#a9d38a",
        ring: "#8fbf70",
        shadow: "#95c177",
        edge: 5.4,
        plot: 5.4,
        walk: 5.2,
        frame: 3.4,
        room: 4.1,
        pallets: [...yard(-2.6, 2.9, -0.5, 3, 2), ...yard(3.2, -2.2, 0.6, 1, 2)],
        yard: 6,
        lost: 5.8,
        blocks: "stone",
        view: { yaw: 0.9, pitch: 0.42 },
        delivery: { kind: "balloon" },
        tea: [3.0, 2.0],
        ladders: [
            [-1.4, -3.9, 1.3],
            [-1.31, -4.24, 1.3],
        ],
        barrow: [-3.6, -1.2, 1.9],
        props: ["clouds", "tree", "bench", "rocks"],
    },
};

export const PLACE_NAMES = Object.keys(PLACES);

// The blocks of each kind: size (across, up, deep) and colours, picked in turn.
export const BLOCKS = {
    crate: { size: [0.36, 0.18, 0.2], colours: ["#d39a5f", "#c78b51", "#dca86e"], trim: "#a8703f" },
    toy: { size: [0.3, 0.18, 0.2], colours: ["#f2c14e", "#f78154", "#5d9cec", "#4d9078", "#b4436c"], trim: "#fff7e6" },
    stone: { size: [0.36, 0.18, 0.2], colours: ["#c7c2b8", "#b8b2a6", "#d3cec4"], trim: "#a39d91" },
};
