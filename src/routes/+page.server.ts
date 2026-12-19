import {
    getUnicodeCategoryRanges,
    getUnicodePanels,
    getUnicodeScriptSections,
    getUnicodeSymbolSections,
} from "#/lib/server/unicode.ts"

export const load = async () => {
    const [panels, categoryRanges, scriptSections, symbolSections] =
        await Promise.all([
            getUnicodePanels(),
            getUnicodeCategoryRanges(),
            getUnicodeScriptSections(),
            getUnicodeSymbolSections(),
        ])

    return {
        panels,
        categoryRanges,
        scriptSections,
        symbolSections,
    }
}
