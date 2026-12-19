import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import unicodeData from "@unicode/unicode-18.0.0"
import unicodeChartIndex from "#/lib/unicode-chart-index.json"
import {
    unicodeGeneralCategories,
    type UnicodeBlock,
    type UnicodeCategoryRange,
    type UnicodeCategoryRanges,
    type UnicodeCharacterGroup,
    type UnicodeChartEntry,
    type UnicodeChartSection,
    type UnicodePanel,
} from "#/lib/unicode-types.ts"

const require = createRequire(join(process.cwd(), "package.json"))
const basicLatinRanges =
    require.resolve("@unicode/unicode-18.0.0/Block/Basic_Latin/ranges.mjs")
const blockDirectory = dirname(dirname(basicLatinRanges))
let panelsPromise: Promise<UnicodePanel[]> | undefined
let categoryRangesPromise: Promise<UnicodeCategoryRanges> | undefined
let scriptSectionsPromise: Promise<UnicodeChartSection[]> | undefined
let symbolSectionsPromise: Promise<UnicodeChartSection[]> | undefined

type RawUnicodeChartEntry = {
    id: string
    name: string
    className: string
    href: string | null
    title: string | null
    children: RawUnicodeChartEntry[]
}

type RawUnicodeChartSection = {
    id: string
    name: string
    entries: RawUnicodeChartEntry[]
}

const chartSections: Record<"scripts" | "symbols", RawUnicodeChartSection[]> =
    unicodeChartIndex

const planeNames = [
    "Basic Multilingual Plane",
    "Supplementary Multilingual Plane",
    "Supplementary Ideographic Plane",
    "Tertiary Ideographic Plane",
    ...Array.from({ length: 10 }, (_, index) => `Reserved Plane ${index + 4}`),
    "Supplementary Special-purpose Plane",
    "Supplementary Private Use Area-A",
    "Supplementary Private Use Area-B",
]

function formatCodePoint(codePoint: number) {
    return `${codePoint.toString(16).toUpperCase().padStart(4, "0")}`
}

export function getUnicodePanels(): Promise<UnicodePanel[]> {
    panelsPromise ??= Promise.all(
        unicodeData.Block.map(async (name) => {
            const rangesUrl = pathToFileURL(
                join(blockDirectory, name, "ranges.mjs"),
            ).href
            const { default: ranges } = (await import(rangesUrl)) as {
                default: UnicodeCategoryRange[]
            }
            const start = ranges[0].begin
            const end = ranges[ranges.length - 1].end - 1

            return {
                id: name,
                name: name.replaceAll("_", " "),
                start,
                end,
                plane: start >>> 16,
                slug: name.toLowerCase().replaceAll("_", "-"),
                range: `${formatCodePoint(start)}–${formatCodePoint(end)}`,
            } satisfies UnicodeBlock
        }),
    ).then((blocks: UnicodeBlock[]) => {
        blocks.sort((left, right) => left.start - right.start)

        return Array.from({ length: 17 }, (_, id) => {
            const start = id * 0x10000
            const end = start + 0xffff

            return {
                id,
                name: planeNames[id],
                start,
                end,
                range: `${formatCodePoint(start)}–${formatCodePoint(end)}`,
                blocks: blocks.filter((block) => block.plane === id),
            }
        })
    })

    return panelsPromise
}

export function getUnicodeCategoryRanges() {
    categoryRangesPromise ??= Promise.all(
        unicodeGeneralCategories.map(async ({ id }) => {
            const rangesUrl = pathToFileURL(
                join(
                    dirname(blockDirectory),
                    "General_Category",
                    id,
                    "ranges.mjs",
                ),
            ).href
            const { default: ranges } = (await import(rangesUrl)) as {
                default: UnicodeCategoryRange[]
            }

            return [
                id,
                ranges.map(({ begin, end }) => ({ begin, end })),
            ] as const
        }),
    ).then((entries) => {
        const categoryRanges = {} as UnicodeCategoryRanges
        for (const [category, ranges] of entries) {
            categoryRanges[category] = ranges
        }
        return categoryRanges
    })

    return categoryRangesPromise
}

function parseChartRanges(title: string | null) {
    if (!title) return []

    return title.split(",").map((part) => {
        const match = part
            .trim()
            .match(/^([0-9A-F]+)(?:\s*[-–]\s*([0-9A-F]+))?$/i)

        if (!match) {
            throw new Error(`Invalid Unicode chart range: ${title}`)
        }

        const begin = Number.parseInt(match[1], 16)
        const last = Number.parseInt(match[2] ?? match[1], 16)
        if (last < begin) {
            throw new Error(`Invalid Unicode chart range: ${title}`)
        }

        return { begin, end: last + 1 }
    })
}

function formatChartRange(ranges: UnicodeCategoryRange[]) {
    return ranges
        .map(
            ({ begin, end }) =>
                `U+${formatCodePoint(begin)}${end - begin > 1 ? `–${formatCodePoint(end - 1)}` : ""}`,
        )
        .join(", ")
}

function chartStartFromHref(href: string) {
    const match = href.match(/(?:^|\/)U([0-9A-F]{4,6})\.pdf$/i)
    return match ? Number.parseInt(match[1], 16) : null
}

function fallbackChartRanges(
    chartStart: number,
    blocks: UnicodeBlock[],
): UnicodeCategoryRange[] {
    const block = blocks.find(
        ({ start, end }) => chartStart >= start && chartStart <= end,
    )
    if (block) return [{ begin: block.start, end: block.end + 1 }]

    if ((chartStart & 0xffff) === 0xff80) {
        return [{ begin: chartStart, end: chartStart + 0x80 }]
    }

    return []
}

function chartEntryClassName(value: string): UnicodeChartEntry["className"] {
    if (value === "mb" || value === "sb" || value === "pb") return value
    throw new Error(`Unknown Unicode chart entry type: ${value}`)
}

function mapChartEntry(
    entry: RawUnicodeChartEntry,
    kind: UnicodeCharacterGroup["kind"],
    blocks: UnicodeBlock[],
    sectionName: string,
    parentName: string | null,
): UnicodeChartEntry {
    const href = entry.href
    const chartStart = href ? chartStartFromHref(href) : null
    const ranges =
        chartStart === null ? []
        : entry.title ? parseChartRanges(entry.title)
        : fallbackChartRanges(chartStart, blocks)
    const chart: UnicodeCharacterGroup | null =
        href && chartStart !== null && ranges.length > 0 ?
            {
                id: entry.id,
                name: entry.name,
                kind,
                ranges,
                count: ranges.reduce(
                    (total, range) => total + range.end - range.begin,
                    0,
                ),
                chartUrl: new URL(
                    href,
                    "https://unicode.org/Public/18.0.0/charts/",
                ).href,
                rangeLabel: formatChartRange(ranges),
                sectionName,
                parentName,
            }
        :   null

    return {
        id: entry.id,
        name: entry.name,
        className: chartEntryClassName(entry.className),
        href,
        title: entry.title,
        chart,
        children: entry.children.map((child) =>
            mapChartEntry(child, kind, blocks, sectionName, entry.name),
        ),
    }
}

function loadUnicodeChartSections(
    key: "scripts" | "symbols",
    kind: UnicodeCharacterGroup["kind"],
) {
    return getUnicodePanels().then((panels) => {
        const blocks = panels.flatMap((panel) => panel.blocks)

        return chartSections[key].map((section) => ({
            id: section.id,
            name: section.name,
            entries: section.entries.map((entry) =>
                mapChartEntry(entry, kind, blocks, section.name, null),
            ),
        }))
    })
}

export function getUnicodeScriptSections() {
    scriptSectionsPromise ??= loadUnicodeChartSections("scripts", "script")
    return scriptSectionsPromise
}

export function getUnicodeSymbolSections() {
    symbolSectionsPromise ??= loadUnicodeChartSections("symbols", "symbols")
    return symbolSectionsPromise
}
