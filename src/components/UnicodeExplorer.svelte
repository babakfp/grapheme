<script lang="ts">
    import { Dialog } from "@ark-ui/svelte/dialog"
    import { Drawer } from "@ark-ui/svelte/drawer"
    import { Menu } from "@ark-ui/svelte/menu"
    import { Portal } from "@ark-ui/svelte/portal"
    import { createListCollection, Select } from "@ark-ui/svelte/select"
    import IconArrowSquareOutRegular from "phosphor-icons-svelte/IconArrowSquareOutRegular.svelte"
    import IconCaretDownRegular from "phosphor-icons-svelte/IconCaretDownRegular.svelte"
    import IconCheckRegular from "phosphor-icons-svelte/IconCheckRegular.svelte"
    import IconCopyRegular from "phosphor-icons-svelte/IconCopyRegular.svelte"
    import IconListRegular from "phosphor-icons-svelte/IconListRegular.svelte"
    import IconXRegular from "phosphor-icons-svelte/IconXRegular.svelte"
    import { onMount, untrack } from "svelte"
    import {
        SvelteSet,
        SvelteURL,
        SvelteURLSearchParams,
    } from "svelte/reactivity"
    import * as v from "valibot"
    import { goto } from "$app/navigation"
    import { resolve } from "$app/paths"
    import { page } from "$app/state"
    import Button from "#/components/Button.svelte"
    import CharacterGrid from "#/components/CharacterGrid.svelte"
    import CustomBlockSelectionMenu from "#/components/CustomBlockSelectionMenu.svelte"
    import CustomBlocksSidebar from "#/components/CustomBlocksSidebar.svelte"
    import SelectionToolbar from "#/components/SelectionToolbar.svelte"
    import Skeleton from "#/components/Skeleton.svelte"
    import UnicodeChartSidebar from "#/components/UnicodeChartSidebar.svelte"
    import UnicodeSidebar from "#/components/UnicodeSidebar.svelte"
    import {
        createCustomBlockCharacterGroup,
        customBlockColors,
        customBlockColorTokens,
        customBlocksStorageKey,
        getCustomBlockColorLabel,
        isCustomBlockColorToken,
        parseCustomBlockState,
        type CustomBlock,
        type CustomBlockColorToken,
    } from "#/lib/custom-blocks.ts"
    import {
        parseExplorerUrlState,
        serializeExplorerUrlState,
        type ExplorerSearchParams,
        type ExplorerUrlState,
    } from "#/lib/explorer-url-state.ts"
    import { toaster } from "#/lib/toast.ts"
    import {
        unicodeGeneralCategories,
        type UnicodeBlock,
        type UnicodeCategoryDisplayMode,
        type UnicodeCategoryRanges,
        type UnicodeCharacterGroup,
        type UnicodeChartEntry,
        type UnicodeChartSection,
        type UnicodeGeneralCategory,
        type UnicodePanel,
        type UnicodeSidebarMode,
    } from "#/lib/unicode-types.ts"

    type ContextTarget =
        | { kind: "character"; codePoint: number }
        | { kind: "block"; block: UnicodeBlock }
        | { kind: "custom-block"; block: CustomBlock }
        | { kind: "panel"; panel: UnicodePanel }
        | { kind: "chart-group"; group: UnicodeCharacterGroup }

    const UNICODE_CHARTS_URL = "https://unicode.org/Public/18.0.0/charts/"
    const DOTTED_CIRCLE = "\u25CC"
    const invisibleOrUnassigned = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Z}]/u
    const combiningMark = /^\p{M}$/u

    const sidebarLabels: Record<UnicodeSidebarMode, string> = {
        blocks: "Blocks",
        scripts: "Scripts",
        symbols: "Symbols and Punctuation",
        custom: "Custom blocks",
    }
    const sidebarModes: UnicodeSidebarMode[] = [
        "blocks",
        "scripts",
        "symbols",
        "custom",
    ]
    const sidebarModeItems = sidebarModes.map((mode) => ({
        label: sidebarLabels[mode],
        value: mode,
    }))
    const sidebarModeCollection = createListCollection({
        items: sidebarModeItems,
    })

    let {
        panels,
        categoryRanges,
        scriptSections,
        symbolSections,
    }: {
        panels: UnicodePanel[]
        categoryRanges: UnicodeCategoryRanges
        scriptSections: UnicodeChartSection[]
        symbolSections: UnicodeChartSection[]
    } = $props()

    const blocks = $derived(panels.flatMap((panel) => panel.blocks))
    const initialBlockId = untrack(() => panels[0]?.blocks[0]?.id ?? "")
    let clientReady = $state(false)
    const urlSearchParams = new SvelteURLSearchParams()
    const selectedCodePoints = new SvelteSet<number>()
    let selectionMode = $state(false)
    let initialGridReady = $state(false)
    let initialGridColumns = $state(8)
    let gridColumnsMeasured = $state(false)
    let sidebarOpen = $state(false)
    let sidebarModeDrawerOpen = $state(false)
    let actionSheetOpen = $state(false)
    let customBlockActionsOpen = $state(false)
    let customBlockMembershipAction = $state<"add" | "remove">()
    let mobileCustomBlockCreatorOpen = $state(false)
    let customBlockEditorOpen = $state(false)
    let blockOpenOptions = $state(false)
    let contextMenuOpen = $state(false)
    let contextTarget = $state<ContextTarget | null>(null)
    // The contextmenu event whose target was already set by a child handler.
    // Compared by identity so it can never get "stuck" between events.
    let handledContextEvent: MouseEvent | undefined
    let innerWidth = $state<number>()
    let isMobile = $derived(innerWidth !== undefined && innerWidth < 768)
    let isTouchOnly = $state(false)
    let navigationRequest = $state({ groupId: initialBlockId, token: 0 })
    let statusRevision = 0
    let characterNames = $state<Map<number, string> | undefined>()
    let nameMapLoading = $state(false)
    let nameMapPromise: Promise<Map<number, string>> | undefined
    let customBlocks = $state<CustomBlock[]>([])
    let usedCustomBlockColors = new SvelteSet<CustomBlockColorToken>()
    let customBlockNameDraft = $state("")
    let customBlockColorDraft = $state<CustomBlockColorToken>(
        "var(--color-sky-500)",
    )
    let customBlockDraftCodePoints = $state<number[]>([])
    let customBlocksReady = $state(false)
    let pendingUrl: SvelteURL | undefined

    const customBlockSubmissionSchema = v.object({
        name: v.pipe(
            v.string(),
            v.trim(),
            v.nonEmpty("Enter a name for the custom block."),
            v.maxLength(64, "Block names must be 64 characters or fewer."),
        ),
        color: v.pipe(
            v.custom<CustomBlockColorToken>(isCustomBlockColorToken),
            v.check(
                (color) => !usedCustomBlockColors.has(color),
                "Choose an unused color and select at least one character.",
            ),
        ),
        codePoints: v.pipe(
            v.array(
                v.pipe(
                    v.number(),
                    v.integer(),
                    v.minValue(0),
                    v.maxValue(0x10ffff),
                ),
            ),
            v.minLength(
                1,
                "Choose an unused color and select at least one character.",
            ),
        ),
    })

    const selectedCount = $derived(selectedCodePoints.size)
    const selectedCharacter = $derived.by(() => {
        if (selectedCount !== 1) return ""

        const codePoint = selectedCodePoints.values().next().value
        return codePoint === undefined ? "" : symbolForMarkdown(codePoint)
    })
    const contextTargetIsSelected = $derived(
        contextTarget?.kind === "character"
            && selectedCodePoints.has(contextTarget.codePoint),
    )
    const contextActionCodePoints = $derived.by(() => {
        if (contextTarget?.kind !== "character") {
            return [...selectedCodePoints]
        }
        return contextTargetIsSelected ?
                [...selectedCodePoints]
            :   [contextTarget.codePoint]
    })
    const contextCustomBlocksContainingSelection = $derived.by(() => {
        const selected = new Set(contextActionCodePoints)
        return customBlocks.filter((block) =>
            block.codePoints.some((codePoint) => selected.has(codePoint)),
        )
    })
    const contextUsesSelection = $derived(
        selectedCount > 1 && contextTargetIsSelected,
    )

    function describeError(prefix: string, error: unknown) {
        return error instanceof Error ?
                `${prefix}: ${error.message}`
            :   `${prefix}.`
    }

    function closeMenus() {
        contextMenuOpen = false
        actionSheetOpen = false
        customBlockActionsOpen = false
        customBlockMembershipAction = undefined
        mobileCustomBlockCreatorOpen = false
    }

    function flattenChartSections(sections: UnicodeChartSection[]) {
        const charts: UnicodeCharacterGroup[] = []

        function visit(entry: UnicodeChartEntry) {
            if (entry.chart) charts.push(entry.chart)
            for (const child of entry.children) visit(child)
        }

        for (const section of sections) {
            for (const entry of section.entries) visit(entry)
        }

        return charts
    }

    const scriptCharacterGroups = $derived(flattenChartSections(scriptSections))
    const symbolCharacterGroups = $derived(flattenChartSections(symbolSections))
    const urlStateOptions = $derived({
        blocks,
        panels,
        scriptGroups: scriptCharacterGroups,
        symbolGroups: symbolCharacterGroups,
        scriptSections,
        symbolSections,
    })
    let urlState = $derived.by(() =>
        parseExplorerUrlState(urlSearchParams, urlStateOptions),
    )
    let activeSidebar = $derived(urlState.sidebar)
    let activeBlockId = $derived(clientReady ? urlState.block : "")
    let blockSearchQuery = $derived(urlState.blockSearch)
    let scriptSearchQuery = $derived(urlState.scriptSearch)
    let symbolSearchQuery = $derived(urlState.symbolSearch)
    let scriptOpenSection = $derived(urlState.scriptSection)
    let symbolOpenSection = $derived(urlState.symbolSection)
    // Writable derived: follows the URL plane, but can be overridden locally
    // (e.g. when the accordion is collapsed) until the URL plane changes.
    let openPanels = $derived<string | undefined>(String(urlState.plane))
    let showHiddenPlanes = $derived(urlState.showHiddenPlanes)
    let selectedCategories = $derived(urlState.categories)
    let categoryDisplayMode = $derived(urlState.categoryDisplayMode)
    const sidebarSkeletonSectionCount = $derived.by(() =>
        activeSidebar === "blocks" ?
            panels.filter((panel) => showHiddenPlanes || panel.id < 4).length
        : activeSidebar === "scripts" ? scriptSections.length
        : activeSidebar === "symbols" ? symbolSections.length
        : customBlocks.length,
    )
    const sidebarSkeletonOpenIndex = $derived.by(() => {
        if (activeSidebar === "blocks") {
            return panels.findIndex((panel) => String(panel.id) === openPanels)
        }
        if (activeSidebar === "custom") return -1

        const sections =
            activeSidebar === "scripts" ? scriptSections : symbolSections
        const openSection =
            activeSidebar === "scripts" ? scriptOpenSection : symbolOpenSection

        return sections.findIndex((section) => section.id === openSection)
    })
    let activeCharacterGroup = $derived.by(() => {
        const groups =
            activeSidebar === "scripts" ? scriptCharacterGroups
            : activeSidebar === "symbols" ? symbolCharacterGroups
            : []
        return groups.find((group) => group.id === urlState.chart) ?? null
    })
    const availableCustomBlockColors = $derived(
        customBlockColorTokens.filter(
            (color) => !usedCustomBlockColors.has(color),
        ),
    )
    const customBlocksContainingSelection = $derived.by(() => {
        const selected = new Set(selectedCodePoints)
        return customBlocks.filter((block) =>
            block.codePoints.some((codePoint) => selected.has(codePoint)),
        )
    })
    const mobileCustomBlockChoices = $derived(
        customBlockMembershipAction === "remove" ?
            contextCustomBlocksContainingSelection
        :   customBlocks,
    )
    const customCharacterGroups = $derived(
        customBlocks.map(createCustomBlockCharacterGroup),
    )
    const activeCharacterGroups = $derived(
        activeSidebar === "scripts" ? scriptCharacterGroups
        : activeSidebar === "symbols" ? symbolCharacterGroups
        : activeSidebar === "custom" ? customCharacterGroups
        : null,
    )

    function selectBlock(block: UnicodeBlock) {
        updateUrlState({
            sidebar: "blocks",
            chart: "",
            block: block.id,
            plane: block.plane,
        })
        navigationRequest = {
            groupId: block.id,
            token: navigationRequest.token + 1,
        }
        sidebarOpen = false
    }

    function selectCharacterGroup(
        group: UnicodeCharacterGroup,
        closeSidebar = true,
    ) {
        const mode = group.kind === "script" ? "scripts" : "symbols"
        updateUrlState({
            sidebar: mode,
            chart: group.id,
        })

        navigationRequest = {
            groupId: group.id,
            token: navigationRequest.token + 1,
        }
        if (closeSidebar) sidebarOpen = false
    }

    function firstChartGroup(sections: UnicodeChartSection[]) {
        function findChart(
            entry: UnicodeChartEntry,
        ): UnicodeCharacterGroup | null {
            if (entry.chart) return entry.chart
            for (const child of entry.children) {
                const chart = findChart(child)
                if (chart) return chart
            }
            return null
        }

        for (const section of sections) {
            for (const entry of section.entries) {
                const chart = findChart(entry)
                if (chart) return chart
            }
        }

        return null
    }

    function setActiveSidebar(mode: UnicodeSidebarMode) {
        if (activeSidebar === mode) return
        if (mode === "blocks") {
            updateUrlState({
                sidebar: "blocks",
                chart: "",
            })
            navigationRequest = {
                groupId: activeBlockId,
                token: navigationRequest.token + 1,
            }
            return
        }
        if (mode === "custom") {
            updateUrlState({
                sidebar: "custom",
                chart: "",
            })
            navigationRequest = {
                groupId: customBlocks[0] ? `custom:${customBlocks[0].id}` : "",
                token: navigationRequest.token + 1,
            }
            return
        }

        const kind = mode === "scripts" ? "script" : "symbols"
        const sections = mode === "scripts" ? scriptSections : symbolSections
        const group =
            activeCharacterGroup?.kind === kind ?
                activeCharacterGroup
            :   firstChartGroup(sections)

        if (group) {
            selectCharacterGroup(group, false)
        } else {
            updateUrlState({
                sidebar: mode,
                chart: "",
            })
        }
    }

    function replaceSearchParams(
        target: SvelteURLSearchParams,
        source: ExplorerSearchParams,
    ) {
        if (target.toString() === source.toString()) return false
        for (const key of new Set(target.keys())) target.delete(key)
        for (const [key, value] of source) target.append(key, value)
        return true
    }

    function replaceWithUrlState(state: ExplorerUrlState) {
        const params = new SvelteURLSearchParams()
        for (const [name, value] of Object.entries(
            serializeExplorerUrlState(state),
        )) {
            params.set(name, value)
        }
        return replaceSearchParams(urlSearchParams, params)
    }

    function commitUrlSearchParams() {
        const baseUrl = pendingUrl ?? new SvelteURL(window.location.href)
        const url = new SvelteURL(baseUrl)
        url.search = urlSearchParams.toString()
        if (url.href === baseUrl.href) return

        pendingUrl = url
        const destination: `/?${string}` | `/#${string}` | "/" =
            url.search ? `/?${url.search.slice(1)}${url.hash}`
            : url.hash ? `/#${url.hash.slice(1)}`
            : "/"
        void goto(resolve(destination), {
            state: page.state,
            shallow: true,
            replace: true,
        }).then(
            () => {
                if (pendingUrl?.href === url.href) pendingUrl = undefined
            },
            (error: unknown) => {
                if (pendingUrl?.href !== url.href) return
                pendingUrl = undefined
                const currentState = parseExplorerUrlState(
                    page.url.searchParams,
                    urlStateOptions,
                )
                replaceWithUrlState(currentState)
                applySelectedCodePoints(currentState.selectedCodePoints)
                selectionMode =
                    isTouchOnly && currentState.selectedCodePoints.length > 0
                showStatus(describeError("URL update failed", error), "error")
            },
        )
    }

    function updateUrlState(updates: Partial<ExplorerUrlState>) {
        const nextState = { ...urlState, ...updates }
        if (!replaceWithUrlState(nextState)) return
        commitUrlSearchParams()
    }

    function applySelectedCodePoints(codePoints: Iterable<number>) {
        selectedCodePoints.clear()
        for (const codePoint of codePoints) {
            selectedCodePoints.add(codePoint)
        }
    }

    function replaceSelectedCodePoints(codePoints: Iterable<number>) {
        const nextCodePoints = [...new Set(codePoints)].sort(
            (left, right) => left - right,
        )
        applySelectedCodePoints(nextCodePoints)
        updateUrlState({ selectedCodePoints: nextCodePoints })
    }

    function setShowHiddenPlanes(show: boolean) {
        updateUrlState({ showHiddenPlanes: show })
    }

    function setOpenPlane(plane: string | undefined) {
        openPanels = plane
        if (plane !== undefined) updateUrlState({ plane: Number(plane) })
    }

    function setCategoryDisplayMode(mode: UnicodeCategoryDisplayMode) {
        updateUrlState({ categoryDisplayMode: mode })
    }

    function setCategoryEnabled(
        category: UnicodeGeneralCategory,
        enabled: boolean,
    ) {
        const selected =
            enabled ?
                selectedCategories.includes(category) ?
                    selectedCategories
                :   [...selectedCategories, category]
            :   selectedCategories.filter((item) => item !== category)

        const nextCategories = unicodeGeneralCategories
            .filter(({ id }) => selected.includes(id))
            .map(({ id }) => id)
        updateUrlState({ categories: nextCategories })
    }

    function rangeIntersectsBlock(
        block: UnicodeBlock,
        ranges: UnicodeCategoryRanges[UnicodeGeneralCategory],
    ) {
        let low = 0
        let high = ranges.length

        while (low < high) {
            const middle = Math.floor((low + high) / 2)
            if (ranges[middle].end <= block.start) low = middle + 1
            else high = middle
        }

        return low < ranges.length && ranges[low].begin <= block.end
    }

    const blocksWithCharacters = $derived.by(() => {
        const result = new SvelteSet<string>()

        for (const block of blocks) {
            if (
                categoryDisplayMode === "dim"
                || selectedCategories.some((category) =>
                    rangeIntersectsBlock(block, categoryRanges[category]),
                )
            ) {
                result.add(block.id)
            }
        }

        return result
    })

    const planesWithBlocks = $derived.by(
        () =>
            new SvelteSet(
                panels
                    .filter((panel) =>
                        panel.blocks.some((block) =>
                            blocksWithCharacters.has(block.id),
                        ),
                    )
                    .map((panel) => panel.id),
            ),
    )

    function updateVisibleBlock(block: UnicodeBlock) {
        if (block.id === activeBlockId) return

        updateUrlState({
            block: block.id,
            plane: block.plane,
        })
    }

    function prepareContextTarget(target: ContextTarget) {
        if (isMobile && target.kind === "character") loadCharacterNames()
        customBlockActionsOpen = false
        customBlockMembershipAction = undefined
        mobileCustomBlockCreatorOpen = false
        contextTarget = target
        blockOpenOptions = false
    }

    function setContextTarget(event: MouseEvent, target: ContextTarget) {
        prepareContextTarget(target)

        if (isMobile) {
            event.preventDefault()
            event.stopPropagation()
            contextMenuOpen = false
            actionSheetOpen = true
        } else {
            handledContextEvent = event
        }
    }

    function handleContextMenu(event: MouseEvent) {
        if (handledContextEvent === event) {
            handledContextEvent = undefined
            return
        }

        event.preventDefault()
        event.stopPropagation()
    }

    function formatCodePoint(codePoint: number) {
        return codePoint.toString(16).toUpperCase().padStart(4, "0")
    }

    function symbolForMarkdown(codePoint: number) {
        const char = String.fromCodePoint(codePoint)

        if (invisibleOrUnassigned.test(char)) {
            return `\\u{${codePoint.toString(16).toUpperCase()}}`
        }
        if (combiningMark.test(char)) return `${DOTTED_CIRCLE}${char}`

        return char
    }

    function markdownCell(value: string) {
        return value
            .replace(/[\\`*_{}[\]<>~|]/g, "\\$&")
            .replace(/[\r\n]+/g, " ")
    }

    function isNameEntry(value: unknown): value is [number, string] {
        return (
            Array.isArray(value)
            && typeof value[0] === "number"
            && typeof value[1] === "string"
        )
    }

    async function getNameMap() {
        if (characterNames) return characterNames

        nameMapPromise ??= (async () => {
            nameMapLoading = true
            const response = await fetch("/unicode-names.json")
            if (!response.ok) {
                throw new Error(
                    `Name data request failed (${response.status}).`,
                )
            }

            const data: unknown = await response.json()
            if (!Array.isArray(data) || !data.every(isNameEntry)) {
                throw new Error("Unicode name data has an invalid format.")
            }

            return new Map<number, string>(data)
        })()

        try {
            characterNames = await nameMapPromise
            return characterNames
        } catch (error) {
            nameMapPromise = undefined
            throw error
        } finally {
            nameMapLoading = false
        }
    }

    function loadCharacterNames() {
        if (characterNames || nameMapPromise) return

        const status = statusRevision
        void getNameMap().catch((error: unknown) => {
            if (statusRevision !== status) return
            showStatus(
                describeError("Character name lookup failed", error),
                "error",
            )
        })
    }

    function showStatus(
        message: string,
        type: "success" | "error" | "warning" | "info" = "success",
    ) {
        const revision = ++statusRevision
        toaster.remove()
        const id = toaster.create({ title: message, type, duration: 2800 })
        return { revision, id }
    }

    function updateStatus(
        status: ReturnType<typeof showStatus>,
        message: string,
        type: "success" | "error" | "warning" | "info" = "success",
    ) {
        if (statusRevision !== status.revision) return
        toaster.update(status.id, { title: message, type, duration: 2800 })
    }

    function replaceUsedCustomBlockColors(
        colors: Iterable<CustomBlockColorToken>,
    ) {
        usedCustomBlockColors.clear()
        for (const color of colors) usedCustomBlockColors.add(color)
    }

    function loadSavedCustomBlocks() {
        try {
            const serialized = window.localStorage.getItem(
                customBlocksStorageKey,
            )
            if (serialized) {
                const saved = parseCustomBlockState(serialized)
                customBlocks = saved.blocks
                replaceUsedCustomBlockColors(saved.usedColors)
            }
        } catch (error) {
            showStatus(
                describeError("Custom blocks could not be loaded", error),
                "error",
            )
        } finally {
            customBlocksReady = true
        }
    }

    function saveCustomBlockState(
        nextBlocks: CustomBlock[],
        nextUsedColors: Set<CustomBlockColorToken>,
    ) {
        if (!customBlocksReady) {
            showStatus("Custom blocks are still loading", "error")
            return false
        }

        try {
            window.localStorage.setItem(
                customBlocksStorageKey,
                JSON.stringify({
                    version: 1,
                    blocks: nextBlocks,
                    usedColors: [...nextUsedColors],
                }),
            )
        } catch (error) {
            showStatus(
                describeError("Custom blocks could not be saved", error),
                "error",
            )
            return false
        }

        customBlocks = nextBlocks
        replaceUsedCustomBlockColors(nextUsedColors)
        return true
    }

    function createCustomBlockName() {
        let suffix = 1
        let name = `Custom block ${suffix}`
        while (customBlocks.some((block) => block.name === name)) {
            suffix++
            name = `Custom block ${suffix}`
        }
        return name
    }

    function openCustomBlockCreator(
        selectedCodePointsForAction = [...selectedCodePoints],
    ) {
        const codePoints = [...selectedCodePointsForAction].sort(
            (a, b) => a - b,
        )
        if (codePoints.length === 0) {
            showStatus(
                "Select characters before creating a custom block.",
                "error",
            )
            return
        }

        const availableColors = customBlockColorTokens.filter(
            (color) => !usedCustomBlockColors.has(color),
        )
        if (availableColors.length === 0) {
            showStatus("All custom block colors have been used.", "error")
            return
        }

        customBlockNameDraft = createCustomBlockName()
        customBlockColorDraft =
            availableColors[Math.floor(Math.random() * availableColors.length)]
        customBlockDraftCodePoints = codePoints
        if (isMobile) {
            mobileCustomBlockCreatorOpen = true
            return
        }

        closeMenus()
        sidebarModeDrawerOpen = false
        requestAnimationFrame(() => {
            customBlockEditorOpen = true
        })
    }

    function openMobileCustomBlockCreator(event: MouseEvent) {
        event.stopPropagation()
        openCustomBlockCreator(contextActionCodePoints)
    }

    function saveNewCustomBlock(event: SubmitEvent) {
        event.preventDefault()
        const formData = new FormData(event.currentTarget as HTMLFormElement)
        const result = v.safeParse(customBlockSubmissionSchema, {
            name: formData.get("name"),
            color: customBlockColorDraft,
            codePoints: customBlockDraftCodePoints,
        })
        if (!result.success) {
            showStatus(result.issues[0].message, "error")
            return
        }

        const block: CustomBlock = {
            id: crypto.randomUUID(),
            ...result.output,
        }
        const usedColors = new SvelteSet(usedCustomBlockColors)
        usedColors.add(block.color)
        if (!saveCustomBlockState([...customBlocks, block], usedColors)) return

        customBlockEditorOpen = false
        exitSelectionMode()
        closeMenus()
        updateUrlState({ sidebar: "custom", chart: "" })
        navigationRequest = {
            groupId: `custom:${block.id}`,
            token: navigationRequest.token + 1,
        }
        sidebarOpen = false
        showStatus(
            `${block.name} created with ${block.codePoints.length} characters`,
        )
    }

    function renameCustomBlock(id: string, name: string) {
        const block = customBlocks.find((candidate) => candidate.id === id)
        if (!block || block.name === name) return
        saveCustomBlockState(
            customBlocks.map((candidate) =>
                candidate.id === id ? { ...candidate, name } : candidate,
            ),
            new Set(usedCustomBlockColors),
        )
    }

    function changeCustomBlockColor(id: string, color: CustomBlockColorToken) {
        const block = customBlocks.find((candidate) => candidate.id === id)
        if (!block || block.color === color) return
        if (usedCustomBlockColors.has(color)) {
            showStatus("That color has already been used.", "error")
            return
        }

        const usedColors = new SvelteSet(usedCustomBlockColors)
        usedColors.add(color)
        saveCustomBlockState(
            customBlocks.map((candidate) =>
                candidate.id === id ? { ...candidate, color } : candidate,
            ),
            usedColors,
        )
    }

    function deleteCustomBlock(id: string) {
        const block = customBlocks.find((candidate) => candidate.id === id)
        if (!block) return
        if (
            !saveCustomBlockState(
                customBlocks.filter((candidate) => candidate.id !== id),
                new Set(usedCustomBlockColors),
            )
        ) {
            return
        }

        showStatus(`${block.name} deleted`, "info")
    }

    function addSelectionToCustomBlock(
        id: string,
        selectedCodePointsForAction = [...selectedCodePoints],
    ) {
        const block = customBlocks.find((candidate) => candidate.id === id)
        if (!block || selectedCodePointsForAction.length === 0) return

        const existing = new Set(block.codePoints)
        const addedCodePoints = selectedCodePointsForAction.filter(
            (codePoint) => !existing.has(codePoint),
        )
        if (addedCodePoints.length === 0) {
            showStatus(
                `All selected characters are already in ${block.name}.`,
                "info",
            )
            closeMenus()
            return
        }

        const codePoints = [...existing, ...addedCodePoints].sort(
            (a, b) => a - b,
        )
        if (
            !saveCustomBlockState(
                customBlocks.map((candidate) =>
                    candidate.id === id ?
                        { ...candidate, codePoints }
                    :   candidate,
                ),
                new Set(usedCustomBlockColors),
            )
        ) {
            return
        }

        showStatus(
            `${addedCodePoints.length} characters added to ${block.name}`,
        )
        closeMenus()
    }

    function removeSelectionFromCustomBlock(
        id: string,
        selectedCodePointsForAction = [...selectedCodePoints],
    ) {
        const block = customBlocks.find((candidate) => candidate.id === id)
        if (!block || selectedCodePointsForAction.length === 0) return

        const selected = new Set(selectedCodePointsForAction)
        const codePoints = block.codePoints.filter(
            (codePoint) => !selected.has(codePoint),
        )
        const removedCount = block.codePoints.length - codePoints.length
        if (removedCount === 0) return

        if (
            !saveCustomBlockState(
                customBlocks.map((candidate) =>
                    candidate.id === id ?
                        { ...candidate, codePoints }
                    :   candidate,
                ),
                new Set(usedCustomBlockColors),
            )
        ) {
            return
        }

        showStatus(`${removedCount} characters removed from ${block.name}`)
        closeMenus()
    }

    function applyMobileCustomBlockAction(id: string) {
        if (customBlockMembershipAction === "add") {
            addSelectionToCustomBlock(id, contextActionCodePoints)
        } else if (customBlockMembershipAction === "remove") {
            removeSelectionFromCustomBlock(id, contextActionCodePoints)
        }
    }

    // Mobile browsers (notably iOS Safari) only allow clipboard writes during
    // the user gesture. Accepting a promise lets us call clipboard.write()
    // synchronously and resolve the text (e.g. after fetching names) later.
    async function writeClipboard(content: string | Promise<string>) {
        if (
            typeof ClipboardItem !== "undefined"
            && typeof navigator.clipboard?.write === "function"
        ) {
            try {
                await navigator.clipboard.write([
                    new ClipboardItem({
                        "text/plain": Promise.resolve(content).then(
                            (text) => new Blob([text], { type: "text/plain" }),
                        ),
                    }),
                ])
                return
            } catch {
                // Fall through to the legacy paths below.
            }
        }

        const text = await content

        if (typeof navigator.clipboard?.writeText === "function") {
            try {
                await navigator.clipboard.writeText(text)
                return
            } catch {
                // Fall through to execCommand.
            }
        }

        // Insecure context (plain HTTP): navigator.clipboard doesn't exist,
        // so use execCommand. The textarea goes inside any open dialog so its
        // focus trap doesn't steal focus (and the selection) from it.
        const host =
            document.activeElement instanceof Element ?
                (document.activeElement.closest("[role='dialog'], dialog")
                ?? document.body)
            :   document.body
        const previouslyFocused = document.activeElement
        const area = document.createElement("textarea")
        area.value = text
        area.setAttribute("readonly", "")
        area.style.cssText =
            "position:fixed;top:0;left:0;opacity:0;font-size:16px"
        host.append(area)
        area.focus({ preventScroll: true })
        area.select()
        area.setSelectionRange(0, text.length)
        let ok: boolean
        try {
            ok = document.execCommand("copy")
        } finally {
            area.remove()
            if (previouslyFocused instanceof HTMLElement) {
                previouslyFocused.focus({ preventScroll: true })
            }
        }
        if (!ok) {
            throw new Error(
                "Clipboard needs HTTPS (or localhost) on this browser.",
            )
        }
    }

    async function copyText(text: string, successMessage: string) {
        try {
            await writeClipboard(text)
            showStatus(successMessage)
        } catch (error) {
            showStatus(describeError("Copy failed", error), "error")
        }
    }

    async function copyCharacter(codePoint: number) {
        const symbol = symbolForMarkdown(codePoint)
        const code = `U+${formatCodePoint(codePoint)}`
        try {
            await writeClipboard(String.fromCodePoint(codePoint))
        } catch (error) {
            showStatus(describeError("Copy failed", error), "error")
            return
        }

        const status = showStatus(`${symbol} · ${code} copied`)
        void getNameMap()
            .then((names) => {
                if (statusRevision !== status.revision) return
                const name = names.get(codePoint) ?? "UNASSIGNED"
                updateStatus(status, `${symbol} · ${code} · ${name} copied`)
            })
            .catch((error: unknown) => {
                if (statusRevision !== status.revision) return
                const reason = describeError(
                    "Character name lookup failed",
                    error,
                )
                updateStatus(
                    status,
                    `${symbol} · ${code} copied. ${reason}`,
                    "error",
                )
            })
    }

    async function buildMarkdownTable(
        title: string,
        codePoints: Iterable<number>,
    ) {
        const names = await getNameMap()
        const lines = [
            `# ${title}`,
            "",
            "| Character | Name | Code point |",
            "| --- | --- | --- |",
        ]

        for (const codePoint of codePoints) {
            const name = names.get(codePoint) ?? "UNASSIGNED"
            lines.push(
                `| ${markdownCell(symbolForMarkdown(codePoint))} | ${markdownCell(name)} | ${formatCodePoint(codePoint)} |`,
            )
        }

        return lines.join("\n")
    }

    async function copyMarkdownTable(
        title: string,
        codePoints: Iterable<number>,
        successMessage: string,
    ) {
        let namesFailed = false
        const table = buildMarkdownTable(title, codePoints).catch(
            (error: unknown) => {
                namesFailed = true
                throw error
            },
        )

        try {
            await writeClipboard(table)
            showStatus(successMessage)
        } catch (error) {
            showStatus(
                describeError(
                    namesFailed ?
                        "Character name lookup failed"
                    :   "Copy failed",
                    error,
                ),
                "error",
            )
        }
    }

    async function copyBlock(block: UnicodeBlock) {
        const codePoints = Array.from(
            { length: block.end - block.start + 1 },
            (_, index) => block.start + index,
        )
        await copyMarkdownTable(
            block.name,
            codePoints,
            `${block.name} copied as a Markdown table`,
        )
        closeMenus()
    }

    async function copyPanel(panel: UnicodePanel) {
        const codePoints: number[] = []

        for (const block of panel.blocks) {
            for (
                let codePoint = block.start;
                codePoint <= block.end;
                codePoint++
            ) {
                codePoints.push(codePoint)
            }
        }

        await copyMarkdownTable(
            panel.name,
            codePoints,
            `${panel.name} copied as a Markdown table`,
        )
        closeMenus()
    }

    async function copySelectedTable() {
        const codePoints = [...selectedCodePoints].sort((a, b) => a - b)
        await copyMarkdownTable(
            "Selected characters",
            codePoints,
            `${codePoints.length} characters copied as a Markdown table`,
        )
        closeMenus()
    }

    async function copyContextTable() {
        const codePoints = [...contextActionCodePoints].sort((a, b) => a - b)
        const title = contextUsesSelection ? "Selected characters" : "Character"
        const countLabel =
            codePoints.length === 1 ?
                "1 character"
            :   `${codePoints.length} characters`

        await copyMarkdownTable(
            title,
            codePoints,
            `${countLabel} copied as a Markdown table`,
        )
        closeMenus()
    }

    async function copySelectedCharacters() {
        const codePoints = [...selectedCodePoints].sort((a, b) => a - b)
        if (codePoints.length === 0) return

        await copyText(
            codePoints
                .map((codePoint) => String.fromCodePoint(codePoint))
                .join(" "),
            `${codePoints.length} selected characters copied`,
        )
        closeMenus()
    }

    function clearSelection() {
        replaceSelectedCodePoints([])
        selectionMode = false
        closeMenus()
        showStatus("Selection cleared", "info")
    }

    function externalUrl(target: ContextTarget) {
        if (target.kind === "character") {
            return `https://symbl.cc/en/${formatCodePoint(target.codePoint)}/`
        }
        if (target.kind === "block") {
            return `https://symbl.cc/en/unicode/blocks/${target.block.slug}/`
        }
        if (target.kind === "chart-group") {
            return target.group.chartUrl
        }
        return UNICODE_CHARTS_URL
    }

    function setExternalTarget() {
        if (!contextTarget) return
        window.open(externalUrl(contextTarget), "_blank", "noopener,noreferrer")
        closeMenus()
    }

    function openUnicodeChart(href: string) {
        const url = new URL(href, UNICODE_CHARTS_URL)
        window.open(url.href, "_blank", "noopener,noreferrer")
    }

    function setExternalBlockTableTarget() {
        if (contextTarget?.kind !== "block") return
        window.open(
            `https://symbl.cc/en/unicode-table/#${contextTarget.block.slug}`,
            "_blank",
            "noopener,noreferrer",
        )
        closeMenus()
    }

    function handleCopyShortcut(event: KeyboardEvent) {
        if (
            event.key.toLowerCase() !== "c"
            || !(event.ctrlKey || event.metaKey)
            || selectedCount === 0
        ) {
            return
        }

        if (
            event.target instanceof Element
            && event.target.closest(
                "input, textarea, select, [contenteditable='true']",
            )
        ) {
            return
        }

        // Let the browser copy any text the user highlighted on the page.
        if (window.getSelection()?.toString()) return

        event.preventDefault()
        void copySelectedCharacters()
    }

    async function handleCharacterClick(codePoint: number) {
        await copyCharacter(codePoint)
    }

    function handleTouchLongPress(codePoint: number) {
        if (!selectionMode) {
            replaceSelectedCodePoints([codePoint])
            selectionMode = true
            return
        }

        prepareContextTarget({ kind: "character", codePoint })
        contextMenuOpen = false
        actionSheetOpen = true
    }

    function openSelectionActions() {
        const codePoint = selectedCodePoints.values().next().value
        if (codePoint === undefined) return

        prepareContextTarget({ kind: "character", codePoint })
        actionSheetOpen = true
    }

    function exitSelectionMode() {
        selectionMode = false
        replaceSelectedCodePoints([])
        actionSheetOpen = false
    }

    async function copyContextCharacter() {
        if (contextTarget?.kind !== "character") return

        try {
            if (contextUsesSelection) {
                await copySelectedCharacters()
            } else {
                await copyCharacter(contextTarget.codePoint)
            }
        } finally {
            closeMenus()
        }
    }

    function copyContextBlock() {
        if (contextTarget?.kind !== "block") return
        void copyBlock(contextTarget.block)
    }

    async function copyCustomBlockCharacters(block: CustomBlock) {
        const blockName = block.name.trim() || "Custom block"
        const codePoints = [...new Set(block.codePoints)].sort((a, b) => a - b)
        if (codePoints.length === 0) {
            showStatus(`${blockName} has no characters to copy.`, "info")
            closeMenus()
            return
        }

        await copyText(
            codePoints
                .map((codePoint) => String.fromCodePoint(codePoint))
                .join(" "),
            `${codePoints.length} characters from ${blockName} copied`,
        )
        closeMenus()
    }

    function copyContextCustomBlockCharacters() {
        if (contextTarget?.kind !== "custom-block") return
        void copyCustomBlockCharacters(contextTarget.block)
    }

    function copyContextCustomBlockTable() {
        if (contextTarget?.kind !== "custom-block") return
        const blockName = contextTarget.block.name.trim() || "Custom block"
        const codePoints = [...new Set(contextTarget.block.codePoints)].sort(
            (a, b) => a - b,
        )
        void copyMarkdownTable(
            blockName,
            codePoints,
            `${blockName} copied as a Markdown table`,
        ).then(closeMenus)
    }

    function copyContextPanel() {
        if (contextTarget?.kind !== "panel") return
        void copyPanel(contextTarget.panel)
    }

    function setContextChartGroup(
        event: MouseEvent,
        group: UnicodeCharacterGroup,
    ) {
        setContextTarget(event, { kind: "chart-group", group })
    }

    function handleWindowResize() {
        if (!isTouchOnly) selectionMode = false
    }

    onMount(() => {
        loadSavedCustomBlocks()
        const touchOnlyMedia = window.matchMedia(
            "(pointer: coarse) and (hover: none)",
        )
        const updateTouchCapability = () => {
            isTouchOnly = touchOnlyMedia.matches
            handleWindowResize()
        }
        touchOnlyMedia.addEventListener("change", updateTouchCapability)
        updateTouchCapability()
        // No hover on touch devices, so names would otherwise load late.
        if (isTouchOnly) loadCharacterNames()

        replaceSearchParams(urlSearchParams, page.url.searchParams)
        const state = parseExplorerUrlState(urlSearchParams, urlStateOptions)
        const changed = replaceWithUrlState(state)
        applySelectedCodePoints(state.selectedCodePoints)
        selectionMode = isTouchOnly && state.selectedCodePoints.length > 0
        navigationRequest = {
            groupId:
                state.sidebar === "custom" ?
                    customBlocks[0] ?
                        `custom:${customBlocks[0].id}`
                    :   ""
                :   state.chart || state.block,
            token: navigationRequest.token + 1,
        }
        clientReady = true
        if (!state.chart && !state.block) initialGridReady = true
        if (changed) commitUrlSearchParams()

        return () => {
            touchOnlyMedia.removeEventListener("change", updateTouchCapability)
        }
    })
</script>

<svelte:head>
    <meta
        name="description"
        content="Browse all 17 Unicode planes and their character blocks."
    />
</svelte:head>

<svelte:window
    bind:innerWidth
    onkeydown={handleCopyShortcut}
    onresize={handleWindowResize}
/>

{#snippet sidebarLoadingSkeleton()}
    <div
        aria-hidden="true"
        class="flex h-full min-h-0 flex-col overflow-hidden"
    >
        <div
            class="flex h-12 shrink-0 items-center gap-2 border-b border-gray-800 px-3"
        >
            <Skeleton class="h-4 w-36 flex-1" />
            <Skeleton class="h-3 w-6" />
            <div class="flex gap-1">
                <Skeleton class="size-7" />
                <Skeleton class="size-7" />
            </div>
        </div>
        <div class="shrink-0 border-b border-gray-800 p-4" aria-hidden="true">
            <div class="flex items-center gap-2">
                <Skeleton
                    class={[
                        "h-10",
                        activeSidebar === "blocks" ? "min-w-0 flex-1" : (
                            "w-full"
                        ),
                    ]}
                />
                {#if activeSidebar === "blocks"}
                    <Skeleton class="size-10" />
                {/if}
            </div>
        </div>
        <div class="min-h-0 flex-1 overflow-hidden pb-16">
            <div class="w-full border-b border-gray-800" aria-hidden="true">
                {#each Array.from( { length: sidebarSkeletonSectionCount } ).keys() as section (section)}
                    <div class="border-b border-gray-800">
                        <div
                            class={[
                                "flex items-center justify-between gap-4 px-4",
                                activeSidebar === "blocks" ? "h-15.25" : "h-11",
                            ]}
                        >
                            <div class="space-y-1">
                                <Skeleton class="h-4 w-28" />
                                {#if activeSidebar === "blocks"}
                                    <Skeleton class="h-3 w-16" />
                                {/if}
                            </div>
                            <Skeleton class="size-4" />
                        </div>
                        {#if section === sidebarSkeletonOpenIndex}
                            <div class="border-t border-gray-800 px-2 pt-2.5">
                                {#each Array.from( { length: 15 } ).keys() as row (row)}
                                    <div
                                        class={[
                                            "flex items-center justify-between gap-4 px-4",
                                            activeSidebar === "blocks" ? "h-10"
                                            :   "h-9",
                                        ]}
                                    >
                                        <Skeleton class="h-3 w-36" />
                                        <Skeleton class="h-3 w-10" />
                                    </div>
                                {/each}
                            </div>
                        {/if}
                    </div>
                {/each}
            </div>
        </div>
    </div>
{/snippet}

{#snippet sidebarSwitcher(isMobileDrawer: boolean)}
    {#snippet mainSidebar()}
        <UnicodeSidebar
            {panels}
            {activeBlockId}
            {showHiddenPlanes}
            {selectedCategories}
            {categoryDisplayMode}
            query={blockSearchQuery}
            onQueryChange={(query: string) =>
                updateUrlState({ blockSearch: query })}
            {blocksWithCharacters}
            {planesWithBlocks}
            onShowHiddenPlanesChange={setShowHiddenPlanes}
            onCategoryChange={setCategoryEnabled}
            onCategoryDisplayModeChange={setCategoryDisplayMode}
            onContextMenuBlock={(event: MouseEvent, block: UnicodeBlock) =>
                setContextTarget(event, { kind: "block", block })}
            onContextMenuPanel={(event: MouseEvent, panel: UnicodePanel) =>
                setContextTarget(event, { kind: "panel", panel })}
            {openPanels}
            onOpenPanelsChange={setOpenPlane}
            onSelectBlock={selectBlock}
        />
    {/snippet}
    {#snippet scriptsSidebar()}
        <UnicodeChartSidebar
            sections={scriptSections}
            activeChartId={activeCharacterGroup?.kind === "script" ?
                activeCharacterGroup.id
            :   ""}
            query={scriptSearchQuery}
            onQueryChange={(query: string) =>
                updateUrlState({ scriptSearch: query })}
            openSection={scriptOpenSection}
            onOpenSectionChange={(section: string | undefined) =>
                updateUrlState({ scriptSection: section ?? "" })}
            searchLabel="Search scripts"
            onSelectChart={selectCharacterGroup}
            onContextMenuChart={setContextChartGroup}
            onOpenChart={openUnicodeChart}
        />
    {/snippet}
    {#snippet symbolsSidebar()}
        <UnicodeChartSidebar
            sections={symbolSections}
            activeChartId={activeCharacterGroup?.kind === "symbols" ?
                activeCharacterGroup.id
            :   ""}
            query={symbolSearchQuery}
            onQueryChange={(query: string) =>
                updateUrlState({ symbolSearch: query })}
            openSection={symbolOpenSection}
            onOpenSectionChange={(section: string | undefined) =>
                updateUrlState({ symbolSection: section ?? "" })}
            searchLabel="Search symbols and punctuation"
            onSelectChart={selectCharacterGroup}
            onContextMenuChart={setContextChartGroup}
            onOpenChart={openUnicodeChart}
        />
    {/snippet}
    {#snippet customBlocksSidebar()}
        <CustomBlocksSidebar
            blocks={customBlocks}
            availableColors={availableCustomBlockColors}
            onContextMenuBlock={(event: MouseEvent, block: CustomBlock) =>
                setContextTarget(event, { kind: "custom-block", block })}
            onRenameBlock={renameCustomBlock}
            onChangeColor={changeCustomBlockColor}
            onDeleteBlock={deleteCustomBlock}
        />
    {/snippet}

    <div class="flex h-full min-h-0 flex-col overflow-hidden">
        <header
            class="flex h-12 shrink-0 items-center border-b border-gray-800"
        >
            <h2
                class="flex h-full min-w-0 flex-1 items-center truncate text-sm font-medium"
            >
                {#if activeSidebar === "blocks"}
                    <a
                        href="https://symbl.cc/en/unicode-table/"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="flex h-full w-full items-center pl-4 hover:underline focus-visible:underline"
                    >
                        {sidebarLabels.blocks}
                    </a>
                {:else if activeSidebar === "scripts"}
                    <a
                        href="{UNICODE_CHARTS_URL}#scripts"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="flex h-full w-full items-center pl-4 hover:underline focus-visible:underline"
                    >
                        {sidebarLabels.scripts}
                    </a>
                {:else if activeSidebar === "symbols"}
                    <a
                        href="{UNICODE_CHARTS_URL}#symbols"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="flex h-full w-full items-center pl-4 hover:underline focus-visible:underline"
                    >
                        {sidebarLabels.symbols}
                    </a>
                {:else}
                    <span class="flex h-full w-full items-center pl-4">
                        {sidebarLabels.custom}
                    </span>
                {/if}
            </h2>
            <div class="flex h-full shrink-0 items-center">
                {#if isMobileDrawer}
                    <Drawer.Root
                        swipeDirection="down"
                        bind:open={sidebarModeDrawerOpen}
                    >
                        <Drawer.Trigger
                            aria-label="Switch Unicode sidebar"
                            title="Switch Unicode sidebar"
                            class="hover:text-foreground flex h-full items-center justify-center border-l border-gray-800 px-4 text-gray-400 focus-visible:outline-2 focus-visible:outline-gray-500"
                        >
                            <IconCaretDownRegular class="size-4" />
                        </Drawer.Trigger>
                        <Portal>
                            <Drawer.Backdrop
                                class="fixed inset-0 z-50 bg-transparent"
                            ></Drawer.Backdrop>
                            <Drawer.Positioner
                                class="fixed inset-0 z-60 flex items-end justify-center"
                            >
                                <Drawer.Content
                                    class="max-h-dvh w-full border-t border-gray-800 bg-gray-900 pb-5 text-xs/relaxed"
                                >
                                    <div class="pt-5 pr-10 pb-3 pl-4 text-left">
                                        <Drawer.Title
                                            class="text-base font-medium"
                                        >
                                            Switch Unicode sidebar
                                        </Drawer.Title>
                                        <Drawer.Description
                                            class="mt-1 text-gray-400"
                                        >
                                            Choose which Unicode navigation to
                                            browse.
                                        </Drawer.Description>
                                    </div>
                                    <div class="grid gap-2 px-4 pb-4">
                                        {#each sidebarModes as mode (mode)}
                                            <Button
                                                variant={(
                                                    activeSidebar === mode
                                                ) ?
                                                    "default"
                                                :   "secondary"}
                                                aria-pressed={activeSidebar
                                                    === mode}
                                                class="w-full justify-between px-4"
                                                onclick={() => {
                                                    setActiveSidebar(mode)
                                                    sidebarModeDrawerOpen = false
                                                }}
                                            >
                                                {sidebarLabels[mode]}
                                                {#if activeSidebar === mode}
                                                    <span
                                                        aria-hidden="true"
                                                        class="inline-flex"
                                                    >
                                                        <IconCheckRegular
                                                            class="size-4"
                                                        />
                                                    </span>
                                                {/if}
                                            </Button>
                                        {/each}
                                    </div>
                                </Drawer.Content>
                            </Drawer.Positioner>
                        </Portal>
                    </Drawer.Root>
                {:else}
                    <div class="hidden h-full md:block">
                        <Select.Root
                            class="h-full"
                            collection={sidebarModeCollection}
                            value={[activeSidebar]}
                            onValueChange={(details) => {
                                const mode = details.value[0]
                                if (
                                    mode === "blocks"
                                    || mode === "scripts"
                                    || mode === "symbols"
                                    || mode === "custom"
                                ) {
                                    setActiveSidebar(mode)
                                }
                            }}
                        >
                            <Select.Control class="h-full">
                                <Select.Trigger
                                    aria-label="Switch Unicode sidebar"
                                    title="Switch Unicode sidebar"
                                    class="hover:text-foreground flex h-full items-center justify-center border-l border-gray-800 px-4 text-gray-400 focus-visible:outline-2 focus-visible:outline-gray-500"
                                >
                                    <Select.ValueText class="sr-only" />
                                    <IconCaretDownRegular class="size-4" />
                                </Select.Trigger>
                            </Select.Control>
                            <Select.Positioner class="z-50">
                                <Select.Content
                                    class="min-w-48 border border-gray-800 bg-gray-900 p-1 text-gray-50 shadow-lg outline-none"
                                >
                                    <Select.List>
                                        {#each sidebarModeItems as item (item.value)}
                                            <Select.Item
                                                {item}
                                                class="flex w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left text-xs outline-none data-[highlighted]:bg-gray-800"
                                            >
                                                <Select.ItemText>
                                                    {item.label}
                                                </Select.ItemText>
                                                <Select.ItemIndicator
                                                    class="inline-flex"
                                                >
                                                    <IconCheckRegular
                                                        class="size-4"
                                                    />
                                                </Select.ItemIndicator>
                                            </Select.Item>
                                        {/each}
                                    </Select.List>
                                </Select.Content>
                            </Select.Positioner>
                        </Select.Root>
                    </div>
                {/if}
            </div>
        </header>
        <div class="min-h-0 flex-1">
            {#if activeSidebar === "blocks"}
                {@render mainSidebar()}
            {:else if activeSidebar === "scripts"}
                {@render scriptsSidebar()}
            {:else if activeSidebar === "symbols"}
                {@render symbolsSidebar()}
            {:else}
                {@render customBlocksSidebar()}
            {/if}
        </div>
    </div>
{/snippet}

{#snippet sidebarContent(isMobileDrawer: boolean)}
    <div class="relative h-full min-h-0" aria-busy={!clientReady}>
        <div class={["h-full min-h-0", { invisible: !clientReady }]}>
            {@render sidebarSwitcher(isMobileDrawer)}
        </div>
        {#if !clientReady}
            <div class="bg-background absolute inset-0 z-10">
                {@render sidebarLoadingSkeleton()}
            </div>
        {/if}
    </div>
{/snippet}

<Menu.Root bind:open={contextMenuOpen}>
    <Menu.ContextTrigger>
        {#snippet asChild(contextTriggerProps)}
            <div {...contextTriggerProps()} class="h-svh min-h-svh">
                <Drawer.Stack>
                    <div
                        role="presentation"
                        class="h-svh min-h-svh"
                        oncontextmenu={handleContextMenu}
                    >
                        <div class="flex h-full flex-col overflow-hidden">
                            <div
                                class="mx-auto flex min-h-0 w-full max-w-450 flex-1"
                            >
                                <aside
                                    class="hidden min-h-0 w-84 shrink-0 overflow-hidden border-r border-gray-800 md:block"
                                    aria-busy={!clientReady}
                                    aria-label="Unicode navigation"
                                >
                                    {@render sidebarContent(false)}
                                </aside>

                                <main
                                    class="relative flex min-h-0 min-w-0 flex-1 flex-col"
                                    aria-busy={!initialGridReady}
                                >
                                    <div class="relative min-h-0 flex-1">
                                        <div
                                            class={[
                                                "flex h-full min-h-0 flex-col",
                                                {
                                                    invisible:
                                                        !initialGridReady,
                                                },
                                            ]}
                                        >
                                            <CharacterGrid
                                                {blocks}
                                                {panels}
                                                {customBlocks}
                                                characterGroups={activeCharacterGroups}
                                                characterGroupLabel={(
                                                    activeSidebar === "custom"
                                                ) ?
                                                    "custom blocks"
                                                :   "charts"}
                                                {categoryRanges}
                                                {selectedCategories}
                                                {categoryDisplayMode}
                                                {selectedCodePoints}
                                                {characterNames}
                                                touchOnly={isTouchOnly}
                                                {selectionMode}
                                                {navigationRequest}
                                                onInitialNavigationApplied={() =>
                                                    (initialGridReady = true)}
                                                onColumnsChange={(
                                                    columns: number,
                                                ) => {
                                                    initialGridColumns = columns
                                                    gridColumnsMeasured = true
                                                }}
                                                onVisibleBlockChange={updateVisibleBlock}
                                                onCharacterHover={loadCharacterNames}
                                                onCharacterClick={handleCharacterClick}
                                                onTouchLongPress={handleTouchLongPress}
                                                onContextMenuCharacter={(
                                                    event: MouseEvent,
                                                    codePoint: number,
                                                ) => {
                                                    if (isTouchOnly) {
                                                        event.preventDefault()
                                                        event.stopPropagation()
                                                        return
                                                    }

                                                    setContextTarget(event, {
                                                        kind: "character",
                                                        codePoint,
                                                    })
                                                }}
                                                onSelectionChange={(
                                                    next: Set<number>,
                                                ) => {
                                                    replaceSelectedCodePoints(
                                                        next,
                                                    )
                                                }}
                                            />
                                        </div>
                                        {#if !initialGridReady}
                                            <div
                                                aria-hidden="true"
                                                class="absolute inset-0 overflow-hidden"
                                            >
                                                <div
                                                    class="flex h-19 items-center justify-between gap-4 border-b border-gray-800 px-5"
                                                >
                                                    <div class="space-y-2">
                                                        <Skeleton
                                                            class="h-4 w-36"
                                                        />
                                                        <Skeleton
                                                            class="h-3 w-24"
                                                        />
                                                    </div>
                                                    <Skeleton
                                                        class="h-3 w-16"
                                                    />
                                                </div>
                                                <div
                                                    class="grid auto-rows-17 grid-cols-(--skeleton-grid-columns) gap-px border-b border-gray-800 bg-gray-900"
                                                    style:--skeleton-grid-columns={(
                                                        gridColumnsMeasured
                                                    ) ?
                                                        `repeat(${initialGridColumns}, minmax(0, 1fr))`
                                                    :   "repeat(auto-fill, minmax(max(60px, calc((100% - 15px) / 16)), 1fr))"}
                                                >
                                                    {#each Array.from( { length: 192 } ).keys() as cell (cell)}
                                                        <div
                                                            class="bg-background flex h-full flex-col items-center justify-center gap-1"
                                                        >
                                                            <Skeleton
                                                                class="size-7"
                                                            />
                                                            <Skeleton
                                                                class="h-2 w-8"
                                                            />
                                                        </div>
                                                    {/each}
                                                </div>
                                            </div>
                                        {/if}
                                    </div>

                                    <SelectionToolbar
                                        {selectedCount}
                                        {selectedCharacter}
                                        {isMobile}
                                        {customBlocks}
                                        matchingBlocks={customBlocksContainingSelection}
                                        canCreateCustomBlock={availableCustomBlockColors.length
                                            > 0}
                                        actions={{
                                            clear: exitSelectionMode,
                                            openMobileActions:
                                                openSelectionActions,
                                            copy: copySelectedCharacters,
                                            copyTable: copySelectedTable,
                                            createCustomBlock:
                                                openCustomBlockCreator,
                                            addToCustomBlock:
                                                addSelectionToCustomBlock,
                                            removeFromCustomBlock:
                                                removeSelectionFromCustomBlock,
                                        }}
                                    />
                                </main>
                            </div>

                            <div
                                class="fixed right-4 bottom-16 z-50 grid justify-items-end gap-4"
                            >
                                <Button
                                    variant="secondary"
                                    size="icon"
                                    class="ring-background size-10 rounded-full border-gray-700 ring md:hidden"
                                    aria-label="Open Unicode navigation"
                                    onclick={() => (sidebarOpen = true)}
                                >
                                    <IconListRegular />
                                </Button>
                            </div>

                            <Drawer.Root
                                swipeDirection="start"
                                bind:open={sidebarOpen}
                            >
                                <Portal>
                                    <Drawer.Backdrop
                                        class="bg-background/50 fixed inset-0 z-40"
                                    />
                                    <Drawer.Positioner
                                        class="fixed inset-0 z-50 flex"
                                    >
                                        <Drawer.Content
                                            class="bg-background mr-16 h-full w-full min-w-0 border-r border-gray-800 p-0 text-xs/relaxed md:hidden"
                                        >
                                            <div class="sr-only">
                                                <Drawer.Title>
                                                    Unicode navigation
                                                </Drawer.Title>
                                                <Drawer.Description>
                                                    Browse Unicode blocks,
                                                    scripts, and symbols.
                                                </Drawer.Description>
                                            </div>
                                            {@render sidebarContent(true)}
                                        </Drawer.Content>
                                    </Drawer.Positioner>
                                </Portal>
                            </Drawer.Root>

                            {#if sidebarOpen}
                                <Button
                                    variant="outline"
                                    size="icon"
                                    class="bg-background fixed top-4 right-4 z-60 shadow-md md:hidden"
                                    aria-label="Close Unicode navigation"
                                    onclick={() => (sidebarOpen = false)}
                                >
                                    <IconXRegular />
                                </Button>
                            {/if}

                            <Drawer.Root
                                swipeDirection="down"
                                bind:open={actionSheetOpen}
                            >
                                <Portal>
                                    <Drawer.Backdrop
                                        class="fixed inset-0 z-40 bg-transparent"
                                    />
                                    <Drawer.Positioner
                                        class="fixed inset-0 z-50 flex items-end justify-center"
                                    >
                                        <Drawer.Content
                                            class="max-h-dvh w-full overflow-y-auto border-t border-gray-800 bg-gray-900 pb-5 text-xs/relaxed"
                                        >
                                            <div
                                                class="pt-5 pr-10 pb-3 pl-4 text-left"
                                            >
                                                <Drawer.Title
                                                    class="text-base font-medium"
                                                >
                                                    {#if mobileCustomBlockCreatorOpen}
                                                        Create custom block
                                                    {:else if customBlockMembershipAction === "add"}
                                                        Add selection to
                                                    {:else if customBlockMembershipAction === "remove"}
                                                        Remove selection from
                                                    {:else if customBlockActionsOpen}
                                                        Custom blocks
                                                    {:else if contextTarget?.kind === "character"}
                                                        Character actions
                                                    {:else if contextTarget?.kind === "custom-block"}
                                                        Custom block actions
                                                    {:else if contextTarget?.kind === "block"}
                                                        Block actions
                                                    {:else if contextTarget?.kind === "panel"}
                                                        {contextTarget.panel
                                                            .name}
                                                    {:else if contextTarget?.kind === "chart-group"}
                                                        Unicode chart
                                                    {/if}
                                                </Drawer.Title>
                                                <Drawer.Description
                                                    class="mt-1 text-gray-400"
                                                >
                                                    {#if mobileCustomBlockCreatorOpen}
                                                        Name this block and
                                                        choose a color for
                                                        {customBlockDraftCodePoints.length}
                                                        selected characters.
                                                    {:else if customBlockMembershipAction}
                                                        Choose a custom block
                                                    {:else if customBlockActionsOpen}
                                                        {contextActionCodePoints.length}
                                                        selected
                                                    {:else if contextTarget?.kind === "character"}
                                                        {#if contextUsesSelection}
                                                            {selectedCount}
                                                            selected
                                                        {:else}
                                                            {symbolForMarkdown(
                                                                contextTarget.codePoint,
                                                            )}
                                                            · U+{formatCodePoint(
                                                                contextTarget.codePoint,
                                                            )}
                                                            · {characterNames ?
                                                                (characterNames.get(
                                                                    contextTarget.codePoint,
                                                                )
                                                                ?? "UNASSIGNED")
                                                            : nameMapLoading ?
                                                                "Loading name…"
                                                            :   "Name unavailable"}
                                                        {/if}
                                                    {:else if contextTarget?.kind === "block"}
                                                        {contextTarget.block
                                                            .range}
                                                    {:else if contextTarget?.kind === "custom-block"}
                                                        {contextTarget.block
                                                            .name
                                                            || "Untitled custom block"}
                                                        ·
                                                        {contextTarget.block
                                                            .codePoints.length}
                                                        characters
                                                    {:else if contextTarget?.kind === "panel"}
                                                        {contextTarget.panel
                                                            .range}
                                                    {:else if contextTarget?.kind === "chart-group"}
                                                        {contextTarget.group
                                                            .name} ·
                                                        {contextTarget.group.count.toLocaleString(
                                                            "en-US",
                                                        )} characters
                                                    {/if}
                                                </Drawer.Description>
                                            </div>
                                            <div class="grid gap-1 px-4 pb-2">
                                                {#if mobileCustomBlockCreatorOpen}
                                                    <form
                                                        class="grid gap-4 px-1 pb-2"
                                                        onsubmit={saveNewCustomBlock}
                                                    >
                                                        <label
                                                            class="grid gap-2 text-xs"
                                                        >
                                                            Block name
                                                            <input
                                                                name="name"
                                                                bind:value={
                                                                    customBlockNameDraft
                                                                }
                                                                maxlength="64"
                                                                required
                                                                class="h-10 border border-gray-700 bg-gray-950 px-3 text-sm text-gray-50 outline-none focus-visible:border-gray-400 focus-visible:outline-1 focus-visible:outline-gray-400"
                                                            />
                                                        </label>
                                                        <fieldset
                                                            class="grid gap-2"
                                                        >
                                                            <legend
                                                                class="text-xs"
                                                            >
                                                                Color · {getCustomBlockColorLabel(
                                                                    customBlockColorDraft,
                                                                )}
                                                            </legend>
                                                            <div
                                                                class="grid grid-cols-6 gap-2"
                                                                role="group"
                                                                aria-label="Choose an unused custom block color"
                                                            >
                                                                {#each customBlockColors as color (color.token)}
                                                                    {@const colorAvailable =
                                                                        color.token
                                                                            === customBlockColorDraft
                                                                        || !usedCustomBlockColors.has(
                                                                            color.token,
                                                                        )}
                                                                    <button
                                                                        type="button"
                                                                        disabled={!colorAvailable}
                                                                        class={[
                                                                            "grid size-9 place-items-center border border-gray-600 bg-(--swatch-color) outline-none focus-visible:ring-2 focus-visible:ring-gray-50 disabled:cursor-not-allowed disabled:opacity-30",
                                                                            {
                                                                                "ring-2 ring-gray-50":
                                                                                    color.token
                                                                                    === customBlockColorDraft,
                                                                            },
                                                                        ]}
                                                                        style:--swatch-color={color.token}
                                                                        aria-label={(
                                                                            colorAvailable
                                                                        ) ?
                                                                            `Use ${color.label}`
                                                                        :   `${color.label} already used`}
                                                                        title={(
                                                                            colorAvailable
                                                                        ) ?
                                                                            `Use ${color.label}`
                                                                        :   `${color.label} already used`}
                                                                        aria-pressed={color.token
                                                                            === customBlockColorDraft}
                                                                        onclick={() =>
                                                                            (customBlockColorDraft =
                                                                                color.token)}
                                                                    ></button>
                                                                {/each}
                                                            </div>
                                                            <p
                                                                class="text-xs text-gray-400"
                                                            >
                                                                Each color can
                                                                only be used
                                                                once.
                                                            </p>
                                                        </fieldset>
                                                        <div
                                                            class="flex justify-end gap-2"
                                                        >
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                onclick={() =>
                                                                    (mobileCustomBlockCreatorOpen = false)}
                                                            >
                                                                Back
                                                            </Button>
                                                            <Button
                                                                type="submit"
                                                            >
                                                                Create block
                                                            </Button>
                                                        </div>
                                                    </form>
                                                {:else if customBlockActionsOpen}
                                                    <Button
                                                        variant="ghost"
                                                        class="justify-start text-gray-400"
                                                        onclick={() => {
                                                            if (
                                                                customBlockMembershipAction
                                                            ) {
                                                                customBlockMembershipAction =
                                                                    undefined
                                                            } else {
                                                                customBlockActionsOpen = false
                                                            }
                                                        }}
                                                    >
                                                        {(
                                                            customBlockMembershipAction
                                                        ) ?
                                                            "Back to custom blocks"
                                                        :   "Back to character actions"}
                                                    </Button>
                                                    {#if customBlockMembershipAction}
                                                        {#each mobileCustomBlockChoices as block (block.id)}
                                                            <Button
                                                                variant="outline"
                                                                class="justify-start"
                                                                onclick={() =>
                                                                    applyMobileCustomBlockAction(
                                                                        block.id,
                                                                    )}
                                                            >
                                                                <span
                                                                    class="size-2.5 bg-(--block-color)"
                                                                    style:--block-color={block.color}
                                                                ></span>
                                                                {block.name
                                                                    || "Untitled custom block"}
                                                            </Button>
                                                        {/each}
                                                    {:else}
                                                        <Button
                                                            variant="outline"
                                                            class="justify-start"
                                                            disabled={availableCustomBlockColors.length
                                                                === 0}
                                                            onclick={openMobileCustomBlockCreator}
                                                        >
                                                            Create new block
                                                        </Button>
                                                        {#if customBlocks.length > 0}
                                                            <Button
                                                                variant="outline"
                                                                class="justify-between"
                                                                onclick={() =>
                                                                    (customBlockMembershipAction =
                                                                        "add")}
                                                            >
                                                                Add selection to
                                                                <IconCaretDownRegular
                                                                    class="size-4 -rotate-90"
                                                                />
                                                            </Button>
                                                        {/if}
                                                        {#if contextCustomBlocksContainingSelection.length > 0}
                                                            <Button
                                                                variant="outline"
                                                                class="justify-between"
                                                                onclick={() =>
                                                                    (customBlockMembershipAction =
                                                                        "remove")}
                                                            >
                                                                Remove selection
                                                                from
                                                                <IconCaretDownRegular
                                                                    class="size-4 -rotate-90"
                                                                />
                                                            </Button>
                                                        {/if}
                                                    {/if}
                                                {:else if contextTarget?.kind === "character"}
                                                    {#if !contextUsesSelection}
                                                        <Button
                                                            variant="outline"
                                                            class="justify-start"
                                                            onclick={setExternalTarget}
                                                        >
                                                            <IconArrowSquareOutRegular
                                                            />
                                                            Open character on symbl.cc
                                                        </Button>
                                                    {/if}
                                                    <Button
                                                        variant="outline"
                                                        class="justify-start"
                                                        onclick={copyContextCharacter}
                                                    >
                                                        <IconCopyRegular />
                                                        {contextUsesSelection ?
                                                            "Copy selected characters"
                                                        :   "Copy character"}
                                                    </Button>
                                                    <Button
                                                        variant="outline"
                                                        class="justify-start"
                                                        onclick={copyContextTable}
                                                    >
                                                        <IconCopyRegular />
                                                        {contextUsesSelection ?
                                                            "Copy selection as Markdown table"
                                                        :   "Copy character as Markdown table"}
                                                    </Button>
                                                    <Button
                                                        variant="outline"
                                                        class="justify-start"
                                                        onclick={() => {
                                                            customBlockMembershipAction =
                                                                undefined
                                                            customBlockActionsOpen = true
                                                        }}
                                                    >
                                                        Custom blocks…
                                                    </Button>
                                                    {#if selectedCount > 0}
                                                        <Button
                                                            variant="ghost"
                                                            class="justify-start text-gray-400"
                                                            onclick={clearSelection}
                                                        >
                                                            <IconXRegular />
                                                            Clear selection
                                                        </Button>
                                                    {/if}
                                                {:else if contextTarget?.kind === "custom-block"}
                                                    <Button
                                                        variant="outline"
                                                        class="h-11 justify-start"
                                                        onclick={copyContextCustomBlockCharacters}
                                                    >
                                                        <IconCopyRegular />
                                                        Copy characters
                                                    </Button>
                                                    <Button
                                                        variant="outline"
                                                        class="h-11 justify-start"
                                                        onclick={copyContextCustomBlockTable}
                                                    >
                                                        <IconCopyRegular />
                                                        Copy as Markdown table
                                                    </Button>
                                                {:else if contextTarget?.kind === "block"}
                                                    <Button
                                                        variant="outline"
                                                        class="h-11 justify-start"
                                                        aria-expanded={blockOpenOptions}
                                                        onclick={() =>
                                                            (blockOpenOptions =
                                                                !blockOpenOptions)}
                                                    >
                                                        <IconArrowSquareOutRegular
                                                        />
                                                        Open on symbl.cc
                                                    </Button>
                                                    {#if blockOpenOptions}
                                                        <div
                                                            class="ml-4 grid gap-2 border-l pl-3"
                                                            role="group"
                                                            aria-label="symbl.cc options"
                                                        >
                                                            <Button
                                                                variant="outline"
                                                                class="h-11 justify-start"
                                                                onclick={setExternalBlockTableTarget}
                                                            >
                                                                <IconArrowSquareOutRegular
                                                                />
                                                                Explorer
                                                            </Button>
                                                            <Button
                                                                variant="outline"
                                                                class="h-11 justify-start"
                                                                onclick={setExternalTarget}
                                                            >
                                                                <IconArrowSquareOutRegular
                                                                />
                                                                Block Page
                                                            </Button>
                                                        </div>
                                                    {/if}
                                                    <Button
                                                        variant="outline"
                                                        class="h-11 justify-start"
                                                        onclick={copyContextBlock}
                                                    >
                                                        <IconCopyRegular />
                                                        Copy block as Markdown table
                                                    </Button>
                                                {:else if contextTarget?.kind === "panel"}
                                                    <Button
                                                        variant="outline"
                                                        class="h-11 justify-start"
                                                        onclick={copyContextPanel}
                                                    >
                                                        <IconCopyRegular />
                                                        Copy plane as Markdown table
                                                    </Button>
                                                {:else if contextTarget?.kind === "chart-group"}
                                                    <Button
                                                        variant="outline"
                                                        class="h-11 justify-start"
                                                        onclick={setExternalTarget}
                                                    >
                                                        <IconArrowSquareOutRegular
                                                        />
                                                        Open Unicode chart PDF
                                                    </Button>
                                                {/if}
                                            </div>
                                        </Drawer.Content>
                                    </Drawer.Positioner>
                                </Portal>
                            </Drawer.Root>
                        </div>
                    </div>
                </Drawer.Stack>
            </div>
        {/snippet}
    </Menu.ContextTrigger>

    <Menu.Positioner class="z-50">
        <Menu.Content
            class="min-w-64 overflow-x-hidden overflow-y-auto border border-gray-800 bg-gray-900 p-1 text-gray-50 shadow-lg outline-none"
        >
            {#if contextTarget?.kind === "character"}
                <Menu.ItemGroup>
                    <Menu.ItemGroupLabel
                        class="px-2 py-2 text-xs text-gray-400"
                    >
                        {#if contextUsesSelection}
                            {selectedCount} selected
                        {:else}
                            {formatCodePoint(contextTarget.codePoint)}
                        {/if}
                    </Menu.ItemGroupLabel>
                    <Menu.Separator class="my-1 h-px bg-gray-800" />
                    {#if !contextUsesSelection}
                        <Menu.Item
                            value="open-character"
                            onclick={setExternalTarget}
                            class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                        >
                            <IconArrowSquareOutRegular />
                            Open on symbl.cc
                        </Menu.Item>
                    {/if}
                    <Menu.Item
                        value="copy-character"
                        onclick={copyContextCharacter}
                        class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                    >
                        <IconCopyRegular />
                        {contextUsesSelection ?
                            "Copy selected characters"
                        :   "Copy character"}
                    </Menu.Item>
                    {#if contextActionCodePoints.length > 0}
                        <Menu.Item
                            value="copy-selection-table"
                            onclick={copyContextTable}
                            class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                        >
                            <IconCopyRegular />
                            {contextUsesSelection ?
                                "Copy selection as Markdown table"
                            :   "Copy character as Markdown table"}
                        </Menu.Item>
                        <Menu.Separator class="my-1 h-px bg-gray-800" />
                    {/if}
                </Menu.ItemGroup>
                <CustomBlockSelectionMenu
                    {customBlocks}
                    matchingBlocks={contextCustomBlocksContainingSelection}
                    canCreateCustomBlock={availableCustomBlockColors.length > 0}
                    onCreateCustomBlock={() =>
                        openCustomBlockCreator(contextActionCodePoints)}
                    onAddSelectionToCustomBlock={(id: string) =>
                        addSelectionToCustomBlock(id, contextActionCodePoints)}
                    onRemoveSelectionFromCustomBlock={(id: string) =>
                        removeSelectionFromCustomBlock(
                            id,
                            contextActionCodePoints,
                        )}
                />
                {#if selectedCount > 0}
                    <Menu.Item
                        value="clear-selection"
                        onclick={clearSelection}
                        class="flex cursor-default items-center gap-2 px-2 py-2 text-xs text-gray-400 outline-none data-[highlighted]:bg-gray-800"
                    >
                        <IconXRegular />
                        Clear selection
                    </Menu.Item>
                {/if}
            {:else if contextTarget?.kind === "custom-block"}
                <Menu.Item
                    value="copy-custom-block-characters"
                    onclick={copyContextCustomBlockCharacters}
                    class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                >
                    <IconCopyRegular />
                    Copy characters
                </Menu.Item>
                <Menu.Item
                    value="copy-custom-block-table"
                    onclick={copyContextCustomBlockTable}
                    class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                >
                    <IconCopyRegular />
                    Copy as Markdown table
                </Menu.Item>
            {:else if contextTarget?.kind === "block"}
                <Menu.Item
                    value="copy-block-table"
                    onclick={copyContextBlock}
                    class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                >
                    <IconCopyRegular />
                    Copy block as Markdown table
                </Menu.Item>
                <Menu.Root>
                    <Menu.TriggerItem
                        class="flex cursor-default items-center justify-between gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                    >
                        Open on symbl.cc
                        <IconCaretDownRegular class="size-3 -rotate-90" />
                    </Menu.TriggerItem>
                    <Menu.Positioner class="z-50">
                        <Menu.Content
                            class="min-w-36 border border-gray-800 bg-gray-900 p-1 text-gray-50 shadow-lg"
                        >
                            <Menu.Item
                                value="open-block-explorer"
                                onclick={setExternalBlockTableTarget}
                                class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                            >
                                <IconArrowSquareOutRegular />
                                Explorer
                            </Menu.Item>
                            <Menu.Item
                                value="open-block-page"
                                onclick={setExternalTarget}
                                class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                            >
                                <IconArrowSquareOutRegular />
                                Block Page
                            </Menu.Item>
                        </Menu.Content>
                    </Menu.Positioner>
                </Menu.Root>
            {:else if contextTarget?.kind === "panel"}
                <Menu.Item
                    value="copy-plane-table"
                    onclick={copyContextPanel}
                    class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                >
                    <IconCopyRegular />
                    Copy plane as Markdown table
                </Menu.Item>
            {:else if contextTarget?.kind === "chart-group"}
                <Menu.ItemGroup>
                    <Menu.ItemGroupLabel
                        class="px-2 py-2 text-xs text-gray-400"
                    >
                        {contextTarget.group.name}
                    </Menu.ItemGroupLabel>
                    <Menu.Separator class="my-1 h-px bg-gray-800" />
                    <Menu.Item
                        value="open-chart-pdf"
                        onclick={setExternalTarget}
                        class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                    >
                        <IconArrowSquareOutRegular />
                        Open Unicode chart PDF
                    </Menu.Item>
                </Menu.ItemGroup>
            {/if}
        </Menu.Content>
    </Menu.Positioner>
</Menu.Root>

<Dialog.Root bind:open={customBlockEditorOpen}>
    <Portal>
        <Dialog.Backdrop class="fixed inset-0 z-70 bg-gray-950/70" />
        <Dialog.Positioner
            class="fixed inset-0 z-80 grid place-items-center p-4"
        >
            <Dialog.Content
                class="custom-block-dialog w-full max-w-md overflow-y-auto border border-gray-800 bg-gray-900 p-5 text-gray-50 shadow-2xl"
            >
                <Dialog.Title class="text-base font-semibold">
                    Create a custom block
                </Dialog.Title>
                <Dialog.Description class="mt-1 text-xs text-gray-400">
                    Name this block and choose an unused color for the selected
                    characters.
                </Dialog.Description>
                <form class="mt-5 grid gap-5" onsubmit={saveNewCustomBlock}>
                    <label class="grid gap-2 text-xs">
                        Block name
                        <input
                            name="name"
                            bind:value={customBlockNameDraft}
                            maxlength="64"
                            required
                            class="h-10 border border-gray-700 bg-gray-950 px-3 text-sm outline-none focus-visible:border-gray-400 focus-visible:outline-1 focus-visible:outline-gray-400"
                        />
                    </label>
                    <fieldset class="grid gap-2">
                        <legend class="text-xs">
                            Color · {getCustomBlockColorLabel(
                                customBlockColorDraft,
                            )}
                        </legend>
                        <div
                            class="grid grid-cols-8 gap-2"
                            role="group"
                            aria-label="Choose an unused custom block color"
                        >
                            {#each customBlockColors as color (color.token)}
                                {@const colorAvailable =
                                    color.token === customBlockColorDraft
                                    || !usedCustomBlockColors.has(color.token)}
                                <button
                                    type="button"
                                    disabled={!colorAvailable}
                                    class={[
                                        "grid size-8 place-items-center border border-gray-600 bg-(--swatch-color) outline-none focus-visible:ring-2 focus-visible:ring-gray-50 disabled:cursor-not-allowed disabled:opacity-30",
                                        {
                                            "ring-2 ring-gray-50":
                                                color.token
                                                === customBlockColorDraft,
                                        },
                                    ]}
                                    style:--swatch-color={color.token}
                                    aria-label={colorAvailable ?
                                        `Use ${color.label}`
                                    :   `${color.label} already used`}
                                    title={colorAvailable ?
                                        color.label
                                    :   `${color.label} already used`}
                                    aria-pressed={color.token
                                        === customBlockColorDraft}
                                    onclick={() =>
                                        (customBlockColorDraft = color.token)}
                                ></button>
                            {/each}
                        </div>
                        <p class="text-xs text-gray-400">
                            Each color can only be used once.
                        </p>
                    </fieldset>
                    <div class="flex justify-end gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onclick={() => (customBlockEditorOpen = false)}
                        >
                            Cancel
                        </Button>
                        <Button type="submit">Create block</Button>
                    </div>
                </form>
            </Dialog.Content>
        </Dialog.Positioner>
    </Portal>
</Dialog.Root>
