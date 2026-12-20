import type { UnicodeCategoryRange } from "#/lib/unicode-types.ts"

export const customBlockColors = [
    { token: "var(--color-red-500)", label: "Red" },
    { token: "var(--color-orange-500)", label: "Orange" },
    { token: "var(--color-amber-500)", label: "Amber" },
    { token: "var(--color-yellow-500)", label: "Yellow" },
    { token: "var(--color-lime-500)", label: "Lime" },
    { token: "var(--color-green-500)", label: "Green" },
    { token: "var(--color-emerald-500)", label: "Emerald" },
    { token: "var(--color-teal-500)", label: "Teal" },
    { token: "var(--color-cyan-500)", label: "Cyan" },
    { token: "var(--color-sky-500)", label: "Sky" },
    { token: "var(--color-blue-500)", label: "Blue" },
    { token: "var(--color-indigo-500)", label: "Indigo" },
    { token: "var(--color-violet-500)", label: "Violet" },
    { token: "var(--color-purple-500)", label: "Purple" },
    { token: "var(--color-fuchsia-500)", label: "Fuchsia" },
    { token: "var(--color-pink-500)", label: "Pink" },
    { token: "var(--color-rose-500)", label: "Rose" },
] as const

export type CustomBlockColorToken = (typeof customBlockColors)[number]["token"]

export const customBlockColorTokens: readonly CustomBlockColorToken[] =
    customBlockColors.map(({ token }) => token)

export function getCustomBlockColorLabel(token: CustomBlockColorToken): string {
    const color = customBlockColors.find((color) => color.token === token)
    if (!color) throw new Error("Custom block color is missing from palette.")
    return color.label
}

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

function isStoredCustomBlock(value: unknown): value is CustomBlock {
    return (
        isRecord(value)
        && typeof value.id === "string"
        && value.id.length > 0
        && typeof value.name === "string"
        && isCustomBlockColorToken(value.color)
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
        || !data.usedColors.every(isCustomBlockColorToken)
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
        let color = block.color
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
        if (!isCustomBlockColorToken(storedColor)) {
            throw new Error("Saved custom color is invalid.")
        }
        usedColors.add(storedColor)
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
