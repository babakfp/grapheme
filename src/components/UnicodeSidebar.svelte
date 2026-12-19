<script lang="ts">
    import type { AccordionValueChangeDetails } from "@ark-ui/svelte/accordion"
    import IconGearSixRegular from "phosphor-icons-svelte/IconGearSixRegular.svelte"
    import IconMagnifyingGlassRegular from "phosphor-icons-svelte/IconMagnifyingGlassRegular.svelte"
    import { tick, untrack } from "svelte"
    import {
        AccordionContent,
        AccordionItem,
        AccordionRoot,
        AccordionTrigger,
    } from "#/components/accordion/index.ts"
    import Button from "#/components/Button.svelte"
    import Checkbox from "#/components/Checkbox.svelte"
    import TextInput from "#/components/TextInput.svelte"
    import {
        unicodeGeneralCategories,
        type UnicodeBlock,
        type UnicodeCategoryDisplayMode,
        type UnicodeGeneralCategory,
        type UnicodePanel,
    } from "#/lib/unicode-types.ts"

    let {
        panels,
        activeBlockId,
        showHiddenPlanes,
        selectedCategories,
        categoryDisplayMode,
        query,
        onQueryChange,
        blocksWithCharacters,
        planesWithBlocks,
        onShowHiddenPlanesChange,
        onCategoryChange,
        onCategoryDisplayModeChange,
        onContextMenuBlock,
        onContextMenuPanel,
        openPanels,
        onOpenPanelsChange,
        onSelectBlock,
    }: {
        panels: UnicodePanel[]
        activeBlockId: string
        showHiddenPlanes: boolean
        selectedCategories: UnicodeGeneralCategory[]
        categoryDisplayMode: UnicodeCategoryDisplayMode
        query: string
        onQueryChange: (query: string) => void
        blocksWithCharacters: Set<string>
        planesWithBlocks: Set<number>
        onShowHiddenPlanesChange: (show: boolean) => void
        onCategoryChange: (
            category: UnicodeGeneralCategory,
            enabled: boolean,
        ) => void
        onCategoryDisplayModeChange: (mode: UnicodeCategoryDisplayMode) => void
        onContextMenuBlock: (event: MouseEvent, block: UnicodeBlock) => void
        onContextMenuPanel: (event: MouseEvent, panel: UnicodePanel) => void
        openPanels: string | undefined
        onOpenPanelsChange: (panel: string | undefined) => void
        onSelectBlock: (block: UnicodeBlock) => void
    } = $props()

    let settingsOpen = $state(false)
    function createBlockElementRefs(panels: UnicodePanel[]) {
        const refs: Record<string, HTMLButtonElement | null> = {}

        for (const panel of panels) {
            for (const block of panel.blocks) {
                refs[block.id] = null
            }
        }

        return refs
    }

    let blockElements = $state(untrack(() => createBlockElementRefs(panels)))
    let sidebarElement: HTMLElement
    let settingsContainer: HTMLDivElement
    const formatPanelValue = (id: number) => id.toString()

    const visiblePanels = $derived(
        showHiddenPlanes ? panels : panels.filter((panel) => panel.id < 4),
    )
    const filteredPanels = $derived.by(() => {
        const search = query.trim().toLowerCase()

        if (!search) return visiblePanels

        return visiblePanels
            .map((panel) => {
                const panelMatches =
                    panel.name.toLowerCase().includes(search)
                    || panel.range.toLowerCase().includes(search)
                    || `plane ${panel.id}`.includes(search)
                const blocks =
                    panelMatches ?
                        panel.blocks
                    :   panel.blocks.filter(
                            (block) =>
                                block.name.toLowerCase().includes(search)
                                || block.range.toLowerCase().includes(search),
                        )

                return { ...panel, blocks }
            })
            .filter((panel) => panel.blocks.length > 0)
    })

    function handleQueryInput(event: Event) {
        if (!(event.currentTarget instanceof HTMLInputElement)) return
        onQueryChange(event.currentTarget.value)
    }

    function handlePanelChange(value: string) {
        onOpenPanelsChange(value || undefined)
    }

    $effect(() => {
        if (!settingsOpen) return

        const handlePointerDown = (event: PointerEvent) => {
            if (
                event.target instanceof Node
                && !settingsContainer.contains(event.target)
            ) {
                settingsOpen = false
            }
        }

        document.addEventListener("pointerdown", handlePointerDown)
        return () =>
            document.removeEventListener("pointerdown", handlePointerDown)
    })

    $effect(() => {
        const activeId = activeBlockId

        if (!activeId) return

        void tick().then(() => {
            const blockElement = blockElements[activeId]
            if (!blockElement?.isConnected) return

            const sidebarRect = sidebarElement.getBoundingClientRect()
            const blockRect = blockElement.getBoundingClientRect()
            if (blockRect.height === 0) return

            if (blockRect.top < sidebarRect.top) {
                sidebarElement.scrollTop += blockRect.top - sidebarRect.top
            } else if (blockRect.bottom > sidebarRect.bottom) {
                sidebarElement.scrollTop +=
                    blockRect.bottom - sidebarRect.bottom
            }
        })
    })
</script>

{#snippet panelItem(panel: UnicodePanel)}
    <AccordionItem value={formatPanelValue(panel.id)}>
        <AccordionTrigger
            oncontextmenu={(event: MouseEvent) =>
                onContextMenuPanel(event, panel)}
            class={[
                {
                    "data-[state=closed]:opacity-50": !planesWithBlocks.has(
                        panel.id,
                    ),
                },
            ]}
        >
            <div class="space-y-1">
                <div class="truncate" title="Plane {panel.id}: {panel.name}">
                    {panel.name}
                </div>
                <div class="text-2xs font-mono text-gray-400">
                    {panel.range}
                </div>
            </div>
        </AccordionTrigger>
        <AccordionContent>
            {#if panel.blocks.length === 0}
                <p class="px-4 py-4 text-xs text-gray-400">
                    No blocks in this plane yet.
                </p>
            {:else}
                {#each panel.blocks as block (block.id)}
                    <Button
                        bind:ref={blockElements[block.id]}
                        variant="ghost"
                        class={[
                            "h-10 w-full justify-between gap-4 border-none px-4",
                            {
                                "text-gray-500": !blocksWithCharacters.has(
                                    block.id,
                                ),
                                "bg-gray-800": activeBlockId === block.id,
                            },
                        ]}
                        aria-current={activeBlockId === block.id ?
                            "location"
                        :   undefined}
                        onclick={() => onSelectBlock(block)}
                        oncontextmenu={(event: MouseEvent) =>
                            onContextMenuBlock(event, block)}
                    >
                        <span class="truncate text-xs font-medium">
                            {block.name}
                        </span>
                        <span class="text-2xs shrink-0 font-mono text-gray-400">
                            {block.range}
                        </span>
                    </Button>
                {/each}
            {/if}
        </AccordionContent>
    </AccordionItem>
{/snippet}

<section class="flex h-full min-h-0 flex-col">
    <header class="shrink-0 border-b border-gray-800 p-4">
        <div class="flex items-center gap-2">
            <label class="relative min-w-0 flex-1">
                <IconMagnifyingGlassRegular
                    class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400"
                />
                <TextInput
                    value={query}
                    oninput={handleQueryInput}
                    type="search"
                    placeholder="Search blocks"
                    aria-label="Search Unicode blocks"
                    class="h-10 pl-9"
                />
            </label>
            <div bind:this={settingsContainer} class="relative shrink-0">
                <Button
                    variant="outline"
                    size="icon"
                    class="h-10 w-10"
                    aria-label="Sidebar settings"
                    aria-expanded={settingsOpen}
                    aria-controls="sidebar-settings"
                    onclick={() => (settingsOpen = !settingsOpen)}
                >
                    <IconGearSixRegular />
                </Button>
                {#if settingsOpen}
                    <div
                        id="sidebar-settings"
                        role="group"
                        aria-label="Sidebar settings"
                        class="absolute top-full right-0 z-50 mt-2 max-h-dvh w-72 overflow-y-auto border border-gray-800 bg-gray-900 p-3 text-gray-50 shadow-lg"
                    >
                        <label
                            class="flex cursor-pointer items-start gap-2 text-sm"
                        >
                            <Checkbox
                                checked={showHiddenPlanes}
                                onCheckedChange={onShowHiddenPlanesChange}
                            />
                            <span>
                                <span class="block font-medium">
                                    Show reserved planes and blocks
                                </span>
                                <span class="mt-1 block text-xs text-gray-400">
                                    Include reserved planes and supplementary
                                    special-purpose and private-use planes.
                                </span>
                            </span>
                        </label>
                        <div class="mt-3 border-t pt-3">
                            <p class="mb-2 text-xs font-semibold">
                                Character categories
                            </p>
                            <div class="grid gap-2">
                                {#each unicodeGeneralCategories as category (category.id)}
                                    <label
                                        class="flex cursor-pointer items-center gap-2 text-sm"
                                    >
                                        <Checkbox
                                            checked={selectedCategories.includes(
                                                category.id,
                                            )}
                                            onCheckedChange={(checked) =>
                                                onCategoryChange(
                                                    category.id,
                                                    checked === true,
                                                )}
                                        />
                                        <span>{category.label}</span>
                                    </label>
                                {/each}
                            </div>
                        </div>
                        {#if selectedCategories.length < unicodeGeneralCategories.length}
                            <div class="mt-3 border-t pt-3">
                                <p class="mb-2 text-xs font-semibold">
                                    Unselected categories
                                </p>
                                <div
                                    role="group"
                                    aria-label="Filtered character display"
                                    class="grid grid-cols-2 gap-2"
                                >
                                    <Button
                                        size="sm"
                                        variant={(
                                            categoryDisplayMode === "remove"
                                        ) ?
                                            "default"
                                        :   "outline"}
                                        aria-pressed={categoryDisplayMode
                                            === "remove"}
                                        onclick={() =>
                                            onCategoryDisplayModeChange(
                                                "remove",
                                            )}
                                    >
                                        Remove
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant={categoryDisplayMode === "dim" ?
                                            "default"
                                        :   "outline"}
                                        aria-pressed={categoryDisplayMode
                                            === "dim"}
                                        onclick={() =>
                                            onCategoryDisplayModeChange("dim")}
                                    >
                                        Dim
                                    </Button>
                                </div>
                                <p class="mt-2 text-xs text-gray-400">
                                    Dim keeps characters visible in muted text.
                                </p>
                            </div>
                        {/if}
                    </div>
                {/if}
            </div>
        </div>
    </header>

    <div
        bind:this={sidebarElement}
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-16"
    >
        <AccordionRoot
            collapsible
            value={openPanels ? [openPanels] : []}
            onValueChange={(details: AccordionValueChangeDetails) =>
                handlePanelChange(details.value[0] ?? "")}
        >
            {#each filteredPanels as panel (panel.id)}
                {@render panelItem(panel)}
            {/each}
        </AccordionRoot>

        {#if filteredPanels.length === 0}
            <p class="px-5 py-8 text-center text-sm text-gray-400">
                No Unicode blocks match “{query}”.
            </p>
        {/if}
    </div>
</section>
