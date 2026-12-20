<script lang="ts">
    import { createVirtualizer } from "@tanstack/svelte-virtual"
    import { tick, untrack } from "svelte"
    import { SvelteMap, SvelteSet } from "svelte/reactivity"
    import { get } from "svelte/store"
    import type {
        CustomBlock,
        CustomBlockCharacterGroup,
        CustomBlockColorToken,
    } from "#/lib/custom-blocks.ts"
    import {
        unicodeGeneralCategories,
        type UnicodeBlock,
        type UnicodeCategoryRange,
        type UnicodeCategoryRanges,
        type UnicodeCharacterGroup,
        type UnicodeGeneralCategory,
        type UnicodePanel,
    } from "#/lib/unicode-types.ts"

    type DisplayGroupBase = {
        id: string
        name: string
        rangeLabel: string
        ranges: UnicodeCategoryRange[]
    }

    type DisplayGroup = DisplayGroupBase
        & (
            | { kind: "block"; plane: number; sourceBlock: UnicodeBlock }
            | {
                  kind: "script" | "symbols"
                  sectionName: string
                  parentName: string | null
              }
            | { kind: "custom"; color: CustomBlockColorToken }
        )

    type DisplayRow =
        | { key: number; kind: "heading"; group: DisplayGroup }
        | {
              key: number
              kind: "characters"
              group: DisplayGroup
              codePoints: number[]
          }

    type GridGroupLayout = {
        group: DisplayGroup
        startRow: number
        characterRowCount: number
        codePointCount: number
        filteredCodePoints?: Uint32Array
    }

    type GridModel = {
        groups: GridGroupLayout[]
        rowCount: number
        keyBase: number
        groupIndexes: Record<string, number>
        groupsById: Record<string, DisplayGroup>
        headingRows: Record<number, true>
        getRow: (index: number) => DisplayRow | undefined
    }

    type GridModelCache = {
        current?: { key: string; model: GridModel }
        previous?: { key: string; model: GridModel }
    }
    type SelectionDrag = {
        pointerId: number
        startCodePoint: number
        selected: Set<number>
        currentCodePoint: number
        modifierPressed: boolean
        selectionChanged: boolean
        anchorCodePoint?: number
    }

    let {
        blocks,
        panels,
        customBlocks,
        characterGroups,
        characterGroupLabel,
        categoryRanges,
        selectedCategories,
        categoryDisplayMode,
        selectedCodePoints,
        characterNames,
        touchOnly,
        selectionMode,
        navigationRequest,
        onInitialNavigationApplied,
        onColumnsChange,
        onVisibleBlockChange,
        onCharacterHover,
        onCharacterClick,
        onTouchLongPress,
        onContextMenuCharacter,
        onSelectionChange,
    }: {
        blocks: UnicodeBlock[]
        panels: UnicodePanel[]
        customBlocks: CustomBlock[]
        characterGroups:
            (UnicodeCharacterGroup | CustomBlockCharacterGroup)[] | null
        characterGroupLabel: "charts" | "custom blocks"
        categoryRanges: UnicodeCategoryRanges
        selectedCategories: UnicodeGeneralCategory[]
        categoryDisplayMode: "remove" | "dim"
        selectedCodePoints: Set<number>
        characterNames: Map<number, string> | undefined
        touchOnly: boolean
        selectionMode: boolean
        navigationRequest: { groupId: string; token: number }
        onInitialNavigationApplied: () => void
        onColumnsChange: (columns: number) => void
        onVisibleBlockChange: (block: UnicodeBlock) => void
        onCharacterHover: () => void
        onCharacterClick: (codePoint: number) => void
        onTouchLongPress: (codePoint: number) => void
        onContextMenuCharacter: (event: MouseEvent, codePoint: number) => void
        onSelectionChange: (codePoints: Set<number>) => void
    } = $props()

    const categoryBits = Object.fromEntries(
        unicodeGeneralCategories.map(({ id }, index) => [id, 1 << index]),
    ) as Record<UnicodeGeneralCategory, number>
    const allCategoryMask = (1 << unicodeGeneralCategories.length) - 1
    const codePointCategoryMasks = untrack(() => {
        const masks = new Uint8Array(0x110000)

        for (const { id } of unicodeGeneralCategories) {
            const bit = categoryBits[id]
            for (const range of categoryRanges[id]) {
                masks.fill(bit, range.begin, range.end)
            }
        }

        return masks
    })

    const selectedCategoryMask = $derived(
        selectedCategories.reduce(
            (mask, category) => mask | categoryBits[category],
            0,
        ),
    )
    const filterMask = $derived(
        categoryDisplayMode === "remove" ? selectedCategoryMask : (
            allCategoryMask
        ),
    )

    const planeNames = $derived(
        new Map(panels.map((panel) => [panel.id, panel.name] as const)),
    )
    let columns = $state(8)
    let scroller = $state<HTMLDivElement>()
    let stickyGroupId = $state("")
    let suppressNextClick = false
    let selectionDrag: SelectionDrag | undefined
    let anchorCodePoint: number | null = null
    let touchLongPressTimer: ReturnType<typeof setTimeout> | undefined
    let suppressClickTimer: ReturnType<typeof setTimeout> | undefined
    let touchStart: { pointerId: number; x: number; y: number } | undefined
    let scrollFrame: number | undefined
    let appliedNavigationToken = 0
    let scheduledNavigationToken = 0
    let initialNavigationHandled = false
    const rowHeight = 68
    const headingHeight = 80

    function matchesCategoryFilter(codePoint: number) {
        return (
            selectedCategoryMask === allCategoryMask
            || (codePointCategoryMasks[codePoint] & selectedCategoryMask) !== 0
        )
    }

    const displayGroups = $derived.by((): DisplayGroup[] => {
        if (characterGroups) {
            return characterGroups.map((group) => {
                if (group.kind === "custom") {
                    return {
                        id: group.id,
                        name: group.name,
                        kind: group.kind,
                        rangeLabel: group.rangeLabel,
                        ranges: group.ranges,
                        color: group.color,
                    }
                }

                return {
                    id: group.id,
                    name: group.name,
                    kind: group.kind,
                    rangeLabel: group.rangeLabel,
                    ranges: group.ranges,
                    sectionName: group.sectionName,
                    parentName: group.parentName,
                }
            })
        }

        return blocks.map((block) => ({
            id: block.id,
            name: block.name,
            kind: "block" as const,
            plane: block.plane,
            rangeLabel: block.range,
            ranges: [{ begin: block.start, end: block.end + 1 }],
            sourceBlock: block,
        }))
    })
    const customBlockMemberships = $derived.by(() => {
        const memberships = new SvelteMap<number, CustomBlock[]>()
        for (const block of customBlocks) {
            for (const codePoint of block.codePoints) {
                const blocksForCharacter = memberships.get(codePoint)
                if (blocksForCharacter) blocksForCharacter.push(block)
                else memberships.set(codePoint, [block])
            }
        }
        return memberships
    })

    const gridModelCache = new WeakMap<object, GridModelCache>()
    const rowKeyStride = 0x100000000
    let nextGridModelId = 0

    function getCachedGridModel(
        source: object,
        key: string,
        create: () => GridModel,
    ) {
        const cached = gridModelCache.get(source)
        if (cached?.current?.key === key) return cached.current.model
        if (cached?.previous?.key === key) {
            const previous = cached.previous
            cached.previous = cached.current
            cached.current = previous
            return previous.model
        }

        const model = create()
        gridModelCache.set(source, {
            current: { key, model },
            previous: cached?.current,
        })
        return model
    }

    function getSelectedCategoryRanges(mask: number) {
        const ranges: UnicodeCategoryRange[] = []
        for (const { id } of unicodeGeneralCategories) {
            if (mask & categoryBits[id]) ranges.push(...categoryRanges[id])
        }

        ranges.sort((left, right) => left.begin - right.begin)

        const merged: UnicodeCategoryRange[] = []
        for (const range of ranges) {
            const previous = merged.at(-1)
            if (previous && range.begin <= previous.end) {
                previous.end = Math.max(previous.end, range.end)
            } else {
                merged.push({ begin: range.begin, end: range.end })
            }
        }
        return merged
    }

    function countMatchingCodePoints(
        ranges: UnicodeCategoryRange[],
        selectedRanges: UnicodeCategoryRange[],
    ) {
        let count = 0
        for (const range of ranges) {
            let low = 0
            let high = selectedRanges.length
            while (low < high) {
                const middle = (low + high) >>> 1
                if (selectedRanges[middle].end <= range.begin) low = middle + 1
                else high = middle
            }

            for (
                let index = low;
                index < selectedRanges.length
                && selectedRanges[index].begin < range.end;
                index++
            ) {
                const selectedRange = selectedRanges[index]
                count +=
                    Math.min(range.end, selectedRange.end)
                    - Math.max(range.begin, selectedRange.begin)
            }
        }
        return count
    }

    function createGridModel(
        groups: DisplayGroup[],
        selectedMask: number,
    ): GridModel {
        const isFiltered = selectedMask !== allCategoryMask
        const selectedRanges =
            isFiltered ? getSelectedCategoryRanges(selectedMask) : []
        const layouts: GridGroupLayout[] = []
        const groupIndexes = Object.create(null) as Record<string, number>
        const groupsById = Object.create(null) as Record<string, DisplayGroup>
        const headingRows = Object.create(null) as Record<number, true>
        let rowCount = 0

        for (const group of groups) {
            let codePointCount = 0
            if (isFiltered) {
                codePointCount = countMatchingCodePoints(
                    group.ranges,
                    selectedRanges,
                )
            } else {
                for (const range of group.ranges) {
                    codePointCount += range.end - range.begin
                }
            }

            const layout: GridGroupLayout = {
                group,
                startRow: rowCount,
                characterRowCount: Math.ceil(codePointCount / columns),
                codePointCount,
            }
            layouts.push(layout)
            groupIndexes[group.id] = rowCount
            groupsById[group.id] = group
            headingRows[rowCount] = true
            rowCount += 1 + layout.characterRowCount
        }

        const keyBase = nextGridModelId++ * rowKeyStride
        if (
            rowCount >= rowKeyStride
            || !Number.isSafeInteger(keyBase + rowCount)
        ) {
            throw new Error("Unicode grid exceeds the virtualizer key range")
        }

        function findGroup(index: number) {
            let low = 0
            let high = layouts.length - 1
            while (low <= high) {
                const middle = (low + high) >>> 1
                const layout = layouts[middle]
                const endRow = layout.startRow + 1 + layout.characterRowCount
                if (index < layout.startRow) high = middle - 1
                else if (index >= endRow) low = middle + 1
                else return layout
            }
            return undefined
        }

        function getFilteredCodePoints(layout: GridGroupLayout) {
            if (layout.filteredCodePoints) return layout.filteredCodePoints

            const codePoints = new Uint32Array(layout.codePointCount)
            let index = 0
            for (const range of layout.group.ranges) {
                for (
                    let codePoint = range.begin;
                    codePoint < range.end;
                    codePoint++
                ) {
                    if (
                        (codePointCategoryMasks[codePoint] & selectedMask)
                        !== 0
                    ) {
                        codePoints[index++] = codePoint
                    }
                }
            }

            if (index !== codePoints.length) {
                throw new Error("Unicode category ranges are inconsistent")
            }

            layout.filteredCodePoints = codePoints
            return codePoints
        }

        function getUnfilteredCodePoints(
            ranges: UnicodeCategoryRange[],
            offset: number,
        ) {
            const codePoints: number[] = []
            let skipped = offset
            for (const range of ranges) {
                const length = range.end - range.begin
                if (skipped >= length) {
                    skipped -= length
                    continue
                }

                for (
                    let codePoint = range.begin + skipped;
                    codePoint < range.end && codePoints.length < columns;
                    codePoint++
                ) {
                    codePoints.push(codePoint)
                }
                skipped = 0
                if (codePoints.length === columns) break
            }
            return codePoints
        }

        const rowCache = Object.create(null) as Record<number, DisplayRow>
        let cachedRowCount = 0
        function getRow(index: number): DisplayRow | undefined {
            const cached = rowCache[index]
            if (cached) return cached

            const layout = findGroup(index)
            if (!layout) return undefined

            let row: DisplayRow
            if (index === layout.startRow) {
                row = {
                    key: keyBase + index,
                    kind: "heading",
                    group: layout.group,
                }
            } else {
                const rowIndex = index - layout.startRow - 1
                const offset = rowIndex * columns
                const codePoints =
                    isFiltered ?
                        Array.from(
                            getFilteredCodePoints(layout).subarray(
                                offset,
                                offset + columns,
                            ),
                        )
                    :   getUnfilteredCodePoints(layout.group.ranges, offset)
                row = {
                    key: keyBase + index,
                    kind: "characters",
                    group: layout.group,
                    codePoints,
                }
            }

            if (cachedRowCount >= 128) {
                for (const key of Object.keys(rowCache)) {
                    delete rowCache[Number(key)]
                }
                cachedRowCount = 0
            }
            rowCache[index] = row
            cachedRowCount++
            return row
        }

        return {
            groups: layouts,
            rowCount,
            keyBase,
            groupIndexes,
            groupsById,
            headingRows,
            getRow,
        }
    }

    const gridModel = $derived.by(() => {
        const source = characterGroups ?? blocks
        return getCachedGridModel(source, `${columns}:${filterMask}`, () =>
            createGridModel(displayGroups, filterMask),
        )
    })

    const stickyGroup = $derived(
        gridModel.groupsById[stickyGroupId] ?? gridModel.groups[0]?.group,
    )

    const virtualizer = createVirtualizer<HTMLDivElement, HTMLDivElement>({
        count: 0,
        getScrollElement: () => scroller ?? null,
        estimateSize: (index) =>
            gridModel.headingRows[index] ? headingHeight : rowHeight,
        getItemKey: (index) => gridModel.keyBase + index,
        initialRect: { width: 1024, height: 640 },
        overscan: 8,
    })

    $effect(() => {
        const { groupId, token } = navigationRequest
        const index = gridModel.groupIndexes[groupId]
        const scrollElement = scroller

        const currentVirtualizer = get(virtualizer)
        currentVirtualizer.setOptions({
            count: gridModel.rowCount,
            getScrollElement: () => scroller ?? null,
        })

        if (
            token === 0
            || token === appliedNavigationToken
            || token === scheduledNavigationToken
            || token !== navigationRequest.token
            || !scrollElement
        ) {
            return
        }

        if (index === undefined) {
            if (!initialNavigationHandled) {
                initialNavigationHandled = true
                onInitialNavigationApplied()
            }
            return
        }

        if (scrollFrame !== undefined) {
            cancelAnimationFrame(scrollFrame)
            scrollFrame = undefined
        }

        const group = gridModel.getRow(index)?.group
        if (group) stickyGroupId = group.id

        scheduledNavigationToken = token
        void tick().then(() => {
            if (token !== navigationRequest.token) return
            currentVirtualizer.scrollToIndex(index, {
                align: "start",
                behavior: "auto",
            })
            appliedNavigationToken = token
            if (!initialNavigationHandled) {
                initialNavigationHandled = true
                onInitialNavigationApplied()
            }
        })
    })

    $effect(() => {
        const observedScroller = scroller
        if (!observedScroller) return

        const updateColumns = () => {
            const nextColumns = Math.min(
                16,
                Math.max(
                    4,
                    Math.floor((observedScroller.clientWidth - 24) / 58),
                ),
            )
            if (nextColumns !== columns) columns = nextColumns
            onColumnsChange(nextColumns)
        }

        updateColumns()
        const observer = new ResizeObserver(updateColumns)
        observer.observe(observedScroller)

        return () => observer.disconnect()
    })

    function codePointsBetween(first: number, last: number) {
        const start = Math.min(first, last)
        const end = Math.max(first, last)
        const codePoints = new SvelteSet<number>()

        for (const group of displayGroups) {
            for (const range of group.ranges) {
                const rangeStart = Math.max(start, range.begin)
                const rangeEnd = Math.min(end + 1, range.end)

                for (
                    let codePoint = rangeStart;
                    codePoint < rangeEnd;
                    codePoint++
                ) {
                    if (
                        categoryDisplayMode === "dim"
                        || matchesCategoryFilter(codePoint)
                    ) {
                        codePoints.add(codePoint)
                    }
                }
            }
        }

        return codePoints
    }

    function suppressCharacterClick() {
        suppressNextClick = true
        clearTimeout(suppressClickTimer)
        suppressClickTimer = setTimeout(() => {
            suppressNextClick = false
            suppressClickTimer = undefined
        }, 1000)
    }

    function handlePointerDown(event: PointerEvent, codePoint: number) {
        if (event.pointerType === "mouse" && event.button === 0) {
            const modifierPressed = event.ctrlKey || event.metaKey
            const drag: SelectionDrag = {
                pointerId: event.pointerId,
                startCodePoint: codePoint,
                selected: new Set(selectedCodePoints),
                currentCodePoint: codePoint,
                modifierPressed,
                selectionChanged: false,
                anchorCodePoint: modifierPressed ? codePoint : undefined,
            }
            selectionDrag = drag
            if (modifierPressed) {
                toggleSelectionDragCharacter(drag, codePoint)
            }
            return
        }

        if (event.pointerType !== "touch" || !touchOnly) return

        clearTimeout(touchLongPressTimer)
        touchStart = {
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
        }
        touchLongPressTimer = setTimeout(() => {
            touchLongPressTimer = undefined
            suppressCharacterClick()
            onTouchLongPress(codePoint)
        }, 500)
    }

    function toggleSelectionDragCharacter(
        drag: SelectionDrag,
        codePoint: number,
    ) {
        drag.anchorCodePoint ??= codePoint
        drag.selectionChanged = true
        if (drag.selected.has(codePoint)) {
            drag.selected.delete(codePoint)
        } else {
            drag.selected.add(codePoint)
        }
        onSelectionChange(new SvelteSet(drag.selected))
    }

    function handleSelectionDragEnter(event: PointerEvent, codePoint: number) {
        const drag = selectionDrag
        if (
            !drag
            || drag.pointerId !== event.pointerId
            || event.pointerType !== "mouse"
            || (event.buttons & 1) === 0
        ) {
            return
        }

        drag.currentCodePoint = codePoint
        const modifierPressed = event.ctrlKey || event.metaKey
        if (!modifierPressed) {
            drag.modifierPressed = false
            return
        }

        if (!drag.modifierPressed) {
            drag.modifierPressed = true
        }
        toggleSelectionDragCharacter(drag, codePoint)
    }

    function handleSelectionDragKeyDown(event: KeyboardEvent) {
        if ((event.key !== "Control" && event.key !== "Meta") || event.repeat) {
            return
        }

        const drag = selectionDrag
        if (!drag || drag.modifierPressed) return

        drag.modifierPressed = true
        toggleSelectionDragCharacter(drag, drag.currentCodePoint)
    }

    function handleSelectionDragKeyUp(event: KeyboardEvent) {
        if (event.key !== "Control" && event.key !== "Meta") return

        const drag = selectionDrag
        if (!drag) return

        drag.modifierPressed = event.ctrlKey || event.metaKey
    }

    function handlePointerMove(event: PointerEvent) {
        if (
            event.pointerType !== "touch"
            || touchStart?.pointerId !== event.pointerId
        ) {
            return
        }

        if (
            Math.hypot(
                event.clientX - touchStart.x,
                event.clientY - touchStart.y,
            ) > 10
        ) {
            clearTimeout(touchLongPressTimer)
            touchLongPressTimer = undefined
            touchStart = undefined
        }
    }

    function handlePointerUp(event: PointerEvent) {
        clearTimeout(touchLongPressTimer)
        touchLongPressTimer = undefined
        touchStart = undefined

        const drag = selectionDrag
        if (drag?.pointerId !== event.pointerId) return
        if (drag.selectionChanged && event.type === "pointerup") {
            anchorCodePoint = drag.anchorCodePoint ?? drag.startCodePoint
            suppressCharacterClick()
        }
        selectionDrag = undefined
    }

    function handleCharacterClick(event: MouseEvent, codePoint: number) {
        if (event.button !== 0) return

        if (suppressNextClick) {
            suppressNextClick = false
            clearTimeout(suppressClickTimer)
            suppressClickTimer = undefined
            return
        }

        if (event.ctrlKey && event.shiftKey && anchorCodePoint !== null) {
            const range = codePointsBetween(anchorCodePoint, codePoint)
            const next = new SvelteSet(selectedCodePoints)
            if ([...range].every((item) => next.has(item))) {
                for (const item of range) next.delete(item)
            } else {
                for (const item of range) next.add(item)
            }
            onSelectionChange(next)
        } else if (event.ctrlKey || event.metaKey) {
            const next = new SvelteSet(selectedCodePoints)
            if (next.has(codePoint)) next.delete(codePoint)
            else next.add(codePoint)
            onSelectionChange(next)
            anchorCodePoint = codePoint
        } else if (touchOnly && selectionMode) {
            const next = new SvelteSet(selectedCodePoints)
            if (next.has(codePoint)) next.delete(codePoint)
            else next.add(codePoint)
            onSelectionChange(next)
        } else {
            onCharacterClick(codePoint)
        }
    }

    function handleScroll() {
        if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame)

        scrollFrame = requestAnimationFrame(() => {
            scrollFrame = undefined
            if (
                !scroller
                || navigationRequest.token !== appliedNavigationToken
            ) {
                return
            }

            const visibleTop = scroller.scrollTop + headingHeight
            const visibleCharacterRow = get(virtualizer)
                .getVirtualItems()
                .find((item) => {
                    const row = gridModel.getRow(item.index)
                    return (
                        item.start + item.size > visibleTop
                        && row?.kind === "characters"
                        && item.key === row.key
                    )
                })
            const row =
                visibleCharacterRow ?
                    gridModel.getRow(visibleCharacterRow.index)
                :   undefined

            if (row?.kind === "characters") {
                stickyGroupId = row.group.id
                if (row.group.kind === "block") {
                    onVisibleBlockChange(row.group.sourceBlock)
                }
            }
        })
    }

    function formatCodePoint(codePoint: number) {
        return `${codePoint.toString(16).toUpperCase().padStart(4, "0")}`
    }

    function unicodeFontClass(codePoint: number) {
        const rangeStart = Math.floor(codePoint / 0x400) * 0x400
        return `u${rangeStart.toString(16).padStart(4, "0")}`
    }

    function displayCharacter(codePoint: number) {
        if (codePoint >= 0xd800 && codePoint <= 0xdfff) return "·"

        const isControl =
            codePoint <= 0x1f || (codePoint >= 0x80 && codePoint <= 0x9f)
        const displayCodePoint = isControl ? 0xe400 + codePoint : codePoint

        return String.fromCodePoint(displayCodePoint)
    }
</script>

<svelte:window
    onkeydown={handleSelectionDragKeyDown}
    onkeyup={handleSelectionDragKeyUp}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerUp}
    onpointermove={handlePointerMove}
/>

<div
    bind:this={scroller}
    onscroll={handleScroll}
    class="overflow-anchor-none h-(--heading-height) min-h-0 flex-1 overflow-y-auto overscroll-contain pb-20"
    style:--heading-height={`${headingHeight}px`}
    aria-label={characterGroups ?
        `Unicode characters in ${characterGroupLabel}`
    :   "Unicode characters in all blocks"}
>
    {#if stickyGroup}
        <header
            class={[
                "bg-background sticky top-0 z-30 -mb-(--heading-height) flex h-(--heading-height) items-center justify-between gap-4 border-b border-gray-800 px-5",
                {
                    "border-s-2 border-s-(--group-color)":
                        stickyGroup.kind === "custom",
                },
            ]}
            style:--group-color={stickyGroup.kind === "custom" ?
                `var(--color-${stickyGroup.color})`
            :   undefined}
        >
            <div class="min-w-0">
                <p class="truncate text-sm font-semibold">
                    {stickyGroup.name}
                </p>
                {#if stickyGroup.kind !== "custom"}
                    <p class="mt-1 text-xs text-gray-400">
                        {#if stickyGroup.kind === "block"}
                            {planeNames.get(stickyGroup.plane)}
                        {:else}
                            {stickyGroup.sectionName}
                            {#if stickyGroup.parentName}
                                · {stickyGroup.parentName}
                            {/if}
                        {/if}
                    </p>
                {/if}
            </div>
            <span class="shrink-0 font-mono text-xs text-gray-400">
                {stickyGroup.rangeLabel}
            </span>
        </header>
    {/if}

    {#if $virtualizer.getVirtualItems().length > 0}
        <div
            class="relative h-(--virtual-content-height) w-full"
            style:--virtual-content-height={`${$virtualizer.getTotalSize()}px`}
        >
            {#each $virtualizer.getVirtualItems() as virtualRow (virtualRow.key)}
                {@const row = gridModel.getRow(virtualRow.index)}
                {#if row}
                    <div
                        data-index={virtualRow.index}
                        class="absolute inset-x-0 top-0 h-(--virtual-row-height) transform-(--virtual-row-transform)"
                        style:--virtual-row-height={`${virtualRow.size}px`}
                        style:--virtual-row-transform={`translateY(${virtualRow.start}px)`}
                    >
                        {#if row.kind === "heading"}
                            <header
                                class={[
                                    "bg-background flex h-(--heading-height) items-center justify-between gap-4 border-b border-gray-800 px-5",
                                    {
                                        "border-s-2 border-s-(--group-color)":
                                            row.group.kind === "custom",
                                    },
                                ]}
                                style:--group-color={(
                                    row.group.kind === "custom"
                                ) ?
                                    `var(--color-${row.group.color})`
                                :   undefined}
                                aria-hidden={row.group.id === stickyGroup?.id}
                            >
                                <div class="min-w-0">
                                    <p class="truncate text-sm font-semibold">
                                        {row.group.name}
                                    </p>
                                    {#if row.group.kind !== "custom"}
                                        <p class="mt-1 text-xs text-gray-400">
                                            {#if row.group.kind === "block"}
                                                {planeNames.get(
                                                    row.group.plane,
                                                )}
                                            {:else}
                                                {row.group.sectionName}
                                                {#if row.group.parentName}
                                                    · {row.group.parentName}
                                                {/if}
                                            {/if}
                                        </p>
                                    {/if}
                                </div>
                                <span
                                    class="shrink-0 font-mono text-xs text-gray-400"
                                >
                                    {row.group.rangeLabel}
                                </span>
                            </header>
                        {:else}
                            <div
                                class="grid h-full grid-cols-(--grid-columns) gap-px border-b border-gray-900 bg-gray-900"
                                style:--grid-columns={`repeat(${columns}, minmax(0, 1fr))`}
                            >
                                {#each row.codePoints as codePoint (codePoint)}
                                    {@const filteredOut =
                                        !matchesCategoryFilter(codePoint)}
                                    {@const symbol =
                                        displayCharacter(codePoint)}
                                    {@const symbolFontClass =
                                        unicodeFontClass(codePoint)}
                                    {@const characterName =
                                        characterNames?.get(codePoint)}
                                    {@const memberships =
                                        customBlockMemberships.get(codePoint)
                                        ?? []}
                                    {@const membershipLabel = memberships
                                        .map(
                                            (block) =>
                                                `${block.name.trim() || "Untitled custom block"} (${block.color.replace("-", " ")})`,
                                        )
                                        .join(", ")}
                                    {@const characterLabel =
                                        symbol === "·" ?
                                            "invisible character"
                                        :   symbol}
                                    <button
                                        type="button"
                                        aria-label={`Select ${characterLabel}, U+${formatCodePoint(codePoint)}${characterName ? `, ${characterName}` : ""}${membershipLabel ? `, in custom blocks ${membershipLabel}` : ""}`}
                                        aria-pressed={selectedCodePoints.has(
                                            codePoint,
                                        )}
                                        title={`${characterLabel} · U+${formatCodePoint(codePoint)}${characterName ? ` · ${characterName}` : ""}${membershipLabel ? ` · Custom blocks: ${membershipLabel}` : ""}`}
                                        class={[
                                            "group bg-background relative flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 transition-colors select-none hover:bg-gray-900 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-gray-500",
                                            {
                                                "outline -outline-offset-6 outline-gray-600 outline-dashed":
                                                    selectedCodePoints.has(
                                                        codePoint,
                                                    ),
                                                "text-gray-500":
                                                    categoryDisplayMode
                                                        === "dim"
                                                    && filteredOut,
                                            },
                                        ]}
                                        onpointerdown={(event) =>
                                            handlePointerDown(event, codePoint)}
                                        onpointerenter={(event) => {
                                            onCharacterHover()
                                            handleSelectionDragEnter(
                                                event,
                                                codePoint,
                                            )
                                        }}
                                        onfocus={onCharacterHover}
                                        onclick={(event) =>
                                            handleCharacterClick(
                                                event,
                                                codePoint,
                                            )}
                                        oncontextmenu={(event) =>
                                            onContextMenuCharacter(
                                                event,
                                                codePoint,
                                            )}
                                    >
                                        {#if memberships.length > 0}
                                            <span
                                                aria-hidden="true"
                                                class="pointer-events-none absolute top-1 right-1 flex items-center gap-0.5"
                                            >
                                                {#each memberships.slice(0, 4) as block (block.id)}
                                                    <span
                                                        class="size-1.5 bg-(--membership-color) ring-1 ring-gray-950"
                                                        style:--membership-color={`var(--color-${block.color})`}
                                                    ></span>
                                                {/each}
                                                {#if memberships.length > 4}
                                                    <span
                                                        class="text-2xs leading-none text-gray-300"
                                                    >
                                                        +{memberships.length
                                                            - 4}
                                                    </span>
                                                {/if}
                                            </span>
                                        {/if}
                                        <span
                                            aria-hidden="true"
                                            class="font-sans text-2xl leading-none sm:text-3xl {symbolFontClass}"
                                        >
                                            {symbol}
                                        </span>
                                        <span
                                            aria-hidden="true"
                                            class="text-2xs font-mono leading-none text-gray-400"
                                        >
                                            {formatCodePoint(codePoint)}
                                        </span>
                                    </button>
                                {/each}
                            </div>
                        {/if}
                    </div>
                {/if}
            {/each}
        </div>
    {/if}
</div>
