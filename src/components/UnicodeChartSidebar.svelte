<script lang="ts">
    import type { AccordionValueChangeDetails } from "@ark-ui/svelte/accordion"
    import IconMagnifyingGlassRegular from "phosphor-icons-svelte/IconMagnifyingGlassRegular.svelte"
    import { onMount } from "svelte"
    import {
        AccordionContent,
        AccordionItem,
        AccordionRoot,
        AccordionTrigger,
    } from "#/components/accordion/index.ts"
    import Button from "#/components/Button.svelte"
    import TextInput from "#/components/TextInput.svelte"
    import type {
        UnicodeCharacterGroup,
        UnicodeChartEntry,
        UnicodeChartSection,
    } from "#/lib/unicode-types.ts"

    let {
        sections,
        activeChartId,
        searchLabel,
        onSelectChart,
        onContextMenuChart,
        onOpenChart,
        query,
        onQueryChange,
        openSection,
        onOpenSectionChange,
        scrollTop,
        onScrollTopChange,
    }: {
        sections: UnicodeChartSection[]
        activeChartId: string
        searchLabel: string
        onSelectChart: (chart: UnicodeCharacterGroup) => void
        onContextMenuChart: (
            event: MouseEvent,
            chart: UnicodeCharacterGroup,
        ) => void
        onOpenChart: (href: string) => void
        query: string
        onQueryChange: (query: string) => void
        openSection: string | undefined
        onOpenSectionChange: (section: string | undefined) => void
        scrollTop: number
        onScrollTopChange: (scrollTop: number) => void
    } = $props()

    let scrollContainer: HTMLDivElement

    const filteredSections = $derived.by(() => {
        const search = query.trim().toLowerCase()
        if (!search) return sections

        return sections
            .map((section) => {
                if (section.name.toLowerCase().includes(search)) {
                    return section
                }

                const entries = section.entries.flatMap((entry) => {
                    const matchingChildren = entry.children.filter((child) =>
                        child.name.toLowerCase().includes(search),
                    )

                    if (entry.name.toLowerCase().includes(search)) {
                        return [entry]
                    }

                    return matchingChildren.length > 0 ?
                            [{ ...entry, children: matchingChildren }]
                        :   []
                })

                return entries.length > 0 ? [{ ...section, entries }] : []
            })
            .flat()
    })

    $effect(() => {
        const search = query.trim().toLowerCase()
        if (!search) return

        const section = sections.find(
            (candidate) =>
                candidate.name.toLowerCase().includes(search)
                || candidate.entries.some(
                    (entry) =>
                        entry.name.toLowerCase().includes(search)
                        || entry.children.some((child) =>
                            child.name.toLowerCase().includes(search),
                        ),
                ),
        )
        if (!section) return

        onOpenSectionChange(section.id)
    })

    function handleQueryInput(event: Event) {
        if (!(event.currentTarget instanceof HTMLInputElement)) return
        onQueryChange(event.currentTarget.value)
    }

    function handleSectionChange(value: string) {
        onOpenSectionChange(value || undefined)
    }

    function activateEntry(entry: UnicodeChartEntry) {
        if (entry.chart) {
            onSelectChart(entry.chart)
        } else if (entry.href) {
            onOpenChart(entry.href)
        }
    }

    function handleScroll(event: Event) {
        if (!(event.currentTarget instanceof HTMLDivElement)) return
        onScrollTopChange(event.currentTarget.scrollTop)
    }

    onMount(() => {
        scrollContainer.scrollTop = scrollTop
    })
</script>

{#snippet chartEntries(entries: UnicodeChartEntry[], isChild = false)}
    {#each entries as entry (entry.id)}
        <div class="min-w-0">
            <div class="flex min-w-0 items-center">
                {#if entry.chart || entry.href}
                    <Button
                        variant="ghost"
                        class={[
                            "h-10 min-w-0 flex-1 justify-between gap-2 px-4",
                            {
                                "bg-gray-800 text-gray-50":
                                    entry.chart?.id === activeChartId,
                                "ml-4 border-l border-l-gray-800": isChild,
                                "border-none": !isChild,
                            },
                        ]}
                        aria-current={entry.chart?.id === activeChartId ?
                            "location"
                        :   undefined}
                        onclick={() => activateEntry(entry)}
                        oncontextmenu={(event: MouseEvent) => {
                            if (entry.chart) {
                                onContextMenuChart(event, entry.chart)
                            }
                        }}
                    >
                        <span
                            class={[
                                "truncate text-xs",
                                {
                                    "font-medium": entry.className === "mb",
                                    italic: entry.className === "pb",
                                },
                            ]}
                        >
                            {entry.name}
                        </span>
                        {#if entry.chart}
                            <span
                                class="text-2xs shrink-0 font-mono text-gray-400"
                                title={entry.chart.rangeLabel}
                            >
                                {entry.chart.rangeLabel}
                            </span>
                        {/if}
                    </Button>
                {:else}
                    <div
                        class="flex min-h-9 min-w-0 flex-1 items-center px-3 py-2"
                    >
                        <span
                            class={[
                                "truncate text-xs",
                                {
                                    "font-medium": entry.className === "mb",
                                    italic: entry.className === "pb",
                                },
                            ]}
                        >
                            {entry.name}
                        </span>
                    </div>
                {/if}
            </div>

            {#if entry.children.length > 0}
                {@render chartEntries(entry.children, true)}
            {/if}
        </div>
    {/each}
{/snippet}

<section class="flex h-full min-h-0 flex-col">
    <header class="shrink-0 border-b border-gray-800 p-4">
        <label class="relative block">
            <IconMagnifyingGlassRegular
                class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400"
            />
            <TextInput
                value={query}
                oninput={handleQueryInput}
                type="search"
                placeholder={searchLabel}
                aria-label={searchLabel}
                class="h-10 pl-9"
            />
        </label>
    </header>

    <div
        bind:this={scrollContainer}
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-16"
        onscroll={handleScroll}
    >
        {#if filteredSections.length > 0}
            <AccordionRoot
                collapsible
                value={openSection ? [openSection] : []}
                onValueChange={(details: AccordionValueChangeDetails) =>
                    handleSectionChange(details.value[0] ?? "")}
            >
                {#each filteredSections as section (section.id)}
                    <AccordionItem value={section.id}>
                        <AccordionTrigger class="h-12">
                            {section.name}
                        </AccordionTrigger>
                        <AccordionContent>
                            {@render chartEntries(section.entries)}
                        </AccordionContent>
                    </AccordionItem>
                {/each}
            </AccordionRoot>
        {:else}
            <p class="px-5 py-8 text-center text-sm text-gray-400">
                No charts match “{query}”.
            </p>
        {/if}
    </div>
</section>
