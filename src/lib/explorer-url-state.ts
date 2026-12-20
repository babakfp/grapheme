import * as v from "valibot"
import {
    unicodeGeneralCategories,
    type UnicodeBlock,
    type UnicodeCharacterGroup,
    type UnicodeChartSection,
    type UnicodeGeneralCategory,
    type UnicodePanel,
} from "#/lib/unicode-types.ts"

const sidebarModes = ["blocks", "scripts", "symbols", "custom"] as const
const categoryDefaults = unicodeGeneralCategories.map(({ id }) => id)

function isGeneralCategory(value: unknown): value is UnicodeGeneralCategory {
    return unicodeGeneralCategories.some(({ id }) => id === value)
}

function parseSelectedCodePoints(value: string) {
    const codePoints = value.split(",").flatMap((token) => {
        if (!/^[\da-f]{1,6}$/i.test(token)) return []

        const codePoint = Number.parseInt(token, 16)
        return codePoint <= 0x10ffff ? [codePoint] : []
    })

    return [...new Set(codePoints)].sort((left, right) => left - right)
}

const categoriesSchema = v.fallback(
    v.pipe(
        v.string(),
        v.transform((value) => (value ? value.split(",") : [])),
        v.array(v.custom<UnicodeGeneralCategory>(isGeneralCategory)),
    ),
    categoryDefaults,
)
const selectedCodePointsSchema = v.fallback(
    v.pipe(v.string(), v.transform(parseSelectedCodePoints)),
    [],
)

export const explorerUrlStateSchema = v.object({
    sidebar: v.fallback(v.picklist(sidebarModes), "blocks"),
    block: v.fallback(v.string(), ""),
    chart: v.fallback(v.string(), ""),
    scriptChart: v.fallback(v.string(), ""),
    symbolChart: v.fallback(v.string(), ""),
    blockSearch: v.fallback(v.string(), ""),
    scriptSearch: v.fallback(v.string(), ""),
    symbolSearch: v.fallback(v.string(), ""),
    scriptSection: v.fallback(v.string(), ""),
    symbolSection: v.fallback(v.string(), ""),
    plane: v.fallback(
        v.pipe(v.string(), v.regex(/^\d+$/), v.toNumber(), v.safeInteger()),
        0,
    ),
    showHiddenPlanes: v.fallback(
        v.pipe(
            v.picklist(["1"]),
            v.transform(() => true),
        ),
        false,
    ),
    categories: categoriesSchema,
    categoryDisplayMode: v.fallback(v.picklist(["remove", "dim"]), "remove"),
    selectedCodePoints: selectedCodePointsSchema,
})

export type ExplorerUrlState = v.InferOutput<typeof explorerUrlStateSchema>

export type ExplorerSearchParams = Pick<URLSearchParams, "has" | "toString">
    & Iterable<[string, string]>

export type ExplorerUrlStateOptions = {
    blocks: UnicodeBlock[]
    panels: UnicodePanel[]
    scriptGroups: UnicodeCharacterGroup[]
    symbolGroups: UnicodeCharacterGroup[]
    scriptSections: UnicodeChartSection[]
    symbolSections: UnicodeChartSection[]
}

export function parseExplorerUrlState(
    params: ExplorerSearchParams,
    options: ExplorerUrlStateOptions,
): ExplorerUrlState {
    const input = Object.fromEntries(params)
    if (!("showHiddenPlanes" in input) && input.showHidden === "1") {
        input.showHiddenPlanes = "1"
    }
    if (!("categoryDisplayMode" in input) && input.categoryMode) {
        input.categoryDisplayMode = input.categoryMode
    }
    if (!("selectedCodePoints" in input) && "selected" in input) {
        input.selectedCodePoints = input.selected
    }
    if (
        !("scriptChart" in input)
        && input.sidebar === "scripts"
        && input.chart
    ) {
        input.scriptChart = input.chart
    }
    if (
        !("symbolChart" in input)
        && input.sidebar === "symbols"
        && input.chart
    ) {
        input.symbolChart = input.chart
    }

    const result = v.safeParse(explorerUrlStateSchema, input)
    const parsed =
        result.success ? result.output : v.parse(explorerUrlStateSchema, {})
    const block =
        options.blocks.find((candidate) => candidate.id === parsed.block)
        ?? options.blocks[0]
    const chartGroups =
        parsed.sidebar === "scripts" ? options.scriptGroups
        : parsed.sidebar === "symbols" ? options.symbolGroups
        : []
    const chart =
        chartGroups.find((candidate) => candidate.id === parsed.chart)
        ?? chartGroups[0]
    const scriptChart =
        options.scriptGroups.find(
            (candidate) => candidate.id === parsed.scriptChart,
        )?.id
        ?? (parsed.sidebar === "scripts" ? chart?.id : undefined)
        ?? options.scriptGroups[0]?.id
        ?? ""
    const symbolChart =
        options.symbolGroups.find(
            (candidate) => candidate.id === parsed.symbolChart,
        )?.id
        ?? (parsed.sidebar === "symbols" ? chart?.id : undefined)
        ?? options.symbolGroups[0]?.id
        ?? ""
    const scriptSection =
        params.has("scriptSection") && parsed.scriptSection === "" ?
            undefined
        :   (options.scriptSections.find(
                (section) => section.id === parsed.scriptSection,
            ) ?? options.scriptSections[0])
    const symbolSection =
        params.has("symbolSection") && parsed.symbolSection === "" ?
            undefined
        :   (options.symbolSections.find(
                (section) => section.id === parsed.symbolSection,
            ) ?? options.symbolSections[0])
    const plane =
        options.panels.find((panel) => panel.id === parsed.plane)?.id
        ?? block?.plane
        ?? options.panels[0]?.id
        ?? 0

    return {
        ...parsed,
        block: block?.id ?? "",
        chart: chart?.id ?? "",
        scriptChart,
        symbolChart,
        scriptSection: scriptSection?.id ?? "",
        symbolSection: symbolSection?.id ?? "",
        plane,
    }
}

export function serializeExplorerUrlState(
    state: ExplorerUrlState,
): Record<string, string> {
    const params: Record<string, string> = { sidebar: state.sidebar }
    if (state.block) params.block = state.block
    if (state.chart) params.chart = state.chart
    if (state.scriptChart) params.scriptChart = state.scriptChart
    if (state.symbolChart) params.symbolChart = state.symbolChart
    if (state.blockSearch) params.blockSearch = state.blockSearch
    if (state.scriptSearch) params.scriptSearch = state.scriptSearch
    if (state.symbolSearch) params.symbolSearch = state.symbolSearch
    params.scriptSection = state.scriptSection
    params.symbolSection = state.symbolSection
    params.plane = String(state.plane)
    if (state.showHiddenPlanes) params.showHidden = "1"
    if (
        !categoryDefaults.every((category) =>
            state.categories.includes(category),
        )
    ) {
        params.categories = state.categories.join(",")
    }
    if (state.categoryDisplayMode !== "remove") {
        params.categoryMode = state.categoryDisplayMode
    }
    if (state.selectedCodePoints.length > 0) {
        params.selected = state.selectedCodePoints
            .map((codePoint) => codePoint.toString(16).toUpperCase())
            .join(",")
    }
    return params
}
