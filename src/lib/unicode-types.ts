export type UnicodeBlock = {
    id: string
    name: string
    start: number
    end: number
    plane: number
    slug: string
    range: string
}

export type UnicodePanel = {
    id: number
    name: string
    range: string
    start: number
    end: number
    blocks: UnicodeBlock[]
}

export const unicodeGeneralCategories = [
    { id: "Letter", label: "Letters" },
    { id: "Mark", label: "Marks" },
    { id: "Number", label: "Numbers" },
    { id: "Punctuation", label: "Punctuation" },
    { id: "Symbol", label: "Symbols" },
    { id: "Separator", label: "Separators" },
    { id: "Other", label: "Other" },
] as const

export type UnicodeGeneralCategory =
    (typeof unicodeGeneralCategories)[number]["id"]
export type UnicodeCategoryDisplayMode = "remove" | "dim"
export type UnicodeCategoryRange = { begin: number; end: number }
export type UnicodeCategoryRanges = Record<
    UnicodeGeneralCategory,
    UnicodeCategoryRange[]
>
export type UnicodeCharacterGroup = {
    id: string
    name: string
    kind: "script" | "symbols"
    ranges: UnicodeCategoryRange[]
    count: number
    chartUrl: string
    rangeLabel: string
    sectionName: string
    parentName: string | null
}
export type UnicodeChartEntry = {
    id: string
    name: string
    className: "mb" | "sb" | "pb"
    href: string | null
    title: string | null
    chart: UnicodeCharacterGroup | null
    children: UnicodeChartEntry[]
}
export type UnicodeChartSection = {
    id: string
    name: string
    entries: UnicodeChartEntry[]
}
export type UnicodeSidebarMode = "blocks" | "scripts" | "symbols" | "custom"
