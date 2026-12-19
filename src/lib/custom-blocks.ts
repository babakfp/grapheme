import type { UnicodeCategoryRange } from "#/lib/unicode-types.ts"

const customBlockColorHues = [
    "red",
    "orange",
    "amber",
    "yellow",
    "lime",
    "green",
    "emerald",
    "teal",
    "cyan",
    "sky",
    "blue",
    "indigo",
    "violet",
    "purple",
    "fuchsia",
    "pink",
    "rose",
] as const
const customBlockColorShades = ["500"] as const
const legacyCustomBlockColorShades = ["300", "500", "700", "900"] as const

type CustomBlockHue = (typeof customBlockColorHues)[number]
type LegacyCustomBlockColorShade = (typeof legacyCustomBlockColorShades)[number]

export type CustomBlockColorToken =
    `${(typeof customBlockColorHues)[number]}-${(typeof customBlockColorShades)[number]}`

export const customBlockColorTokens = customBlockColorHues.flatMap((hue) =>
    customBlockColorShades.map(
        (shade): CustomBlockColorToken => `${hue}-${shade}`,
    ),
)

export type CustomBlock = {
    id: string
    name: string
    color: CustomBlockColorToken
    codePoints: number[]
}

export type CustomBlockCharacterGroup = {
    id: string
    name: string
    kind: "custom"
    ranges: UnicodeCategoryRange[]
    rangeLabel: string
    sectionName: "Custom blocks"
    parentName: null
    color: CustomBlockColorToken
}

export type CustomBlockState = {
    blocks: CustomBlock[]
    usedColors: CustomBlockColorToken[]
}

type StoredCustomBlock = Omit<CustomBlock, "color"> & { color: string }

export const customBlocksStorageKey = "grapheme.custom-blocks.v1"

export function isCustomBlockColorToken(
    value: unknown,
): value is CustomBlockColorToken {
    return (
        typeof value === "string"
        && (customBlockColorTokens as readonly string[]).includes(value)
    )
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isCustomBlockHue(value: string): value is CustomBlockHue {
    return (customBlockColorHues as readonly string[]).includes(value)
}

function isLegacyCustomBlockColorShade(
    value: string,
): value is LegacyCustomBlockColorShade {
    return (legacyCustomBlockColorShades as readonly string[]).includes(value)
}

function normalizeStoredColorToken(
    value: unknown,
): CustomBlockColorToken | undefined {
    if (typeof value !== "string") return
    const separator = value.lastIndexOf("-")
    const hue = value.slice(0, separator)
    const shade = value.slice(separator + 1)
    if (!isCustomBlockHue(hue) || !isLegacyCustomBlockColorShade(shade)) {
        return
    }

    return `${hue}-500`
}

function isStoredCustomBlock(value: unknown): value is StoredCustomBlock {
    return (
        isRecord(value)
        && typeof value.id === "string"
        && value.id.length > 0
        && typeof value.name === "string"
        && normalizeStoredColorToken(value.color) !== undefined
        && Array.isArray(value.codePoints)
        && value.codePoints.every(
            (codePoint) =>
                typeof codePoint === "number"
                && Number.isInteger(codePoint)
                && codePoint >= 0
                && codePoint <= 0x10ffff,
        )
    )
}

export function parseCustomBlockState(serialized: string): CustomBlockState {
    const data: unknown = JSON.parse(serialized)
    if (
        !isRecord(data)
        || data.version !== 1
        || !Array.isArray(data.blocks)
        || !data.blocks.every(isStoredCustomBlock)
        || !Array.isArray(data.usedColors)
        || !data.usedColors.every(
            (color) => normalizeStoredColorToken(color) !== undefined,
        )
    ) {
        throw new Error("Saved custom blocks have an invalid format.")
    }

    const storedBlocks = data.blocks
    const blockIds = new Set(storedBlocks.map((block) => block.id))
    if (blockIds.size !== storedBlocks.length) {
        throw new Error("Saved custom blocks contain duplicate IDs.")
    }

    const assignedColors = new Set<CustomBlockColorToken>()
    const blocks = storedBlocks.map((block) => {
        let color = normalizeStoredColorToken(block.color)
        if (!color) throw new Error("Saved custom block has an invalid color.")
        if (assignedColors.has(color)) {
            const replacement = customBlockColorTokens.find(
                (token) => !assignedColors.has(token),
            )
            if (!replacement) {
                throw new Error(
                    "Saved custom blocks exceed the 17-color palette.",
                )
            }
            color = replacement
        }
        assignedColors.add(color)
        return { ...block, color }
    })

    const usedColors = new Set<CustomBlockColorToken>()
    for (const storedColor of data.usedColors) {
        const color = normalizeStoredColorToken(storedColor)
        if (!color) throw new Error("Saved custom color is invalid.")
        usedColors.add(color)
    }
    for (const block of blocks) usedColors.add(block.color)

    return { blocks, usedColors: [...usedColors] }
}

export function createCustomBlockCharacterGroup(
    block: CustomBlock,
): CustomBlockCharacterGroup {
    const codePoints = [...new Set(block.codePoints)].sort((a, b) => a - b)
    const ranges: UnicodeCategoryRange[] = []

    for (const codePoint of codePoints) {
        const previous = ranges.at(-1)
        if (previous?.end === codePoint) {
            previous.end++
        } else {
            ranges.push({ begin: codePoint, end: codePoint + 1 })
        }
    }

    return {
        id: `custom:${block.id}`,
        name: block.name.trim() || "Untitled custom block",
        kind: "custom",
        ranges,
        rangeLabel: `${codePoints.length.toLocaleString("en-US")} ${codePoints.length === 1 ? "character" : "characters"}`,
        sectionName: "Custom blocks",
        parentName: null,
        color: block.color,
    }
}
