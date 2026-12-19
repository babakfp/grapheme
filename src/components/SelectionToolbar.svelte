<script lang="ts">
    import IconCopyRegular from "phosphor-icons-svelte/IconCopyRegular.svelte"
    import IconDotsThreeRegular from "phosphor-icons-svelte/IconDotsThreeRegular.svelte"
    import IconXRegular from "phosphor-icons-svelte/IconXRegular.svelte"
    import Button from "#/components/Button.svelte"
    import CustomBlockSelectionMenu from "#/components/CustomBlockSelectionMenu.svelte"
    import type { CustomBlock } from "#/lib/custom-blocks.ts"

    type SelectionActions = {
        clear: () => void
        openMobileActions: () => void
        copy: () => void | Promise<void>
        copyTable: () => void | Promise<void>
        createCustomBlock: () => void
        addToCustomBlock: (id: string) => void
        removeFromCustomBlock: (id: string) => void
    }

    let {
        selectedCount,
        selectedCharacter,
        isMobile,
        customBlocks,
        matchingBlocks,
        canCreateCustomBlock,
        actions,
    }: {
        selectedCount: number
        selectedCharacter: string
        isMobile: boolean
        customBlocks: CustomBlock[]
        matchingBlocks: CustomBlock[]
        canCreateCustomBlock: boolean
        actions: SelectionActions
    } = $props()

    let optionsOpen = $state(false)
    let optionsDetails = $state<HTMLDetailsElement | undefined>(undefined)

    function runAction(action: () => void | Promise<void>) {
        optionsOpen = false
        void action()
    }

    function closeOptionsOnOutsidePointer(event: PointerEvent) {
        if (
            optionsOpen
            && event.target instanceof Node
            && !optionsDetails?.contains(event.target)
        ) {
            optionsOpen = false
        }
    }

    function closeOptionsOnEscape(event: KeyboardEvent) {
        if (!optionsOpen || event.key !== "Escape") return

        optionsOpen = false
        optionsDetails?.querySelector("summary")?.focus()
    }
</script>

<svelte:window
    onpointerdown={closeOptionsOnOutsidePointer}
    onkeydown={closeOptionsOnEscape}
/>

{#if selectedCount > 0}
    <div
        class="pointer-events-none absolute inset-x-0 bottom-16 z-30 flex justify-center px-4"
    >
        <div
            class="ring-background pointer-events-none flex h-10 items-center gap-1 rounded-full border border-gray-800 bg-gray-900 px-1 shadow-xl ring"
        >
            <Button
                variant="ghost"
                size="icon"
                class="pointer-events-auto rounded-full"
                aria-label="Clear selection"
                onclick={actions.clear}
            >
                <IconXRegular />
            </Button>
            <span
                aria-live="polite"
                aria-label={`${selectedCount} ${selectedCount === 1 ? "character" : "characters"} selected`}
                class="pointer-events-none flex min-w-10 items-center justify-center px-2 text-sm text-gray-100 tabular-nums"
            >
                {#if selectedCount === 1}
                    <span class="text-xl leading-none">
                        {selectedCharacter}
                    </span>
                {:else}
                    {selectedCount} selected
                {/if}
            </span>
            {#if isMobile}
                <Button
                    variant="ghost"
                    size="icon"
                    class="pointer-events-auto rounded-full"
                    aria-label="Open selection options"
                    onclick={actions.openMobileActions}
                >
                    <IconDotsThreeRegular class="size-5" />
                </Button>
            {:else}
                <details
                    bind:this={optionsDetails}
                    bind:open={optionsOpen}
                    class="pointer-events-none relative"
                >
                    <summary
                        class="pointer-events-auto inline-flex size-8 cursor-pointer list-none items-center justify-center rounded-full border border-transparent text-gray-200 transition-colors outline-none hover:bg-gray-800 hover:text-gray-50 focus-visible:border-gray-500 focus-visible:outline-1 focus-visible:outline-gray-500 [&::-webkit-details-marker]:hidden"
                        aria-label="Open selection options"
                    >
                        <IconDotsThreeRegular class="size-5" />
                    </summary>
                    {#if optionsOpen}
                        <div
                            class="pointer-events-auto absolute right-0 bottom-full z-50 mb-2 min-w-56 border border-gray-800 bg-gray-900 p-1 text-gray-50 shadow-lg"
                        >
                            <Button
                                variant="ghost"
                                class="w-full justify-start"
                                onclick={() => runAction(actions.copy)}
                            >
                                <IconCopyRegular />
                                Copy selected characters
                            </Button>
                            <Button
                                variant="ghost"
                                class="w-full justify-start"
                                onclick={() => runAction(actions.copyTable)}
                            >
                                <IconCopyRegular />
                                Copy selection as Markdown table
                            </Button>
                            <div class="my-1 h-px bg-gray-800"></div>
                            <CustomBlockSelectionMenu
                                clickOnly
                                {customBlocks}
                                {matchingBlocks}
                                {canCreateCustomBlock}
                                onCreateCustomBlock={() =>
                                    runAction(actions.createCustomBlock)}
                                onAddSelectionToCustomBlock={(id: string) =>
                                    runAction(() =>
                                        actions.addToCustomBlock(id),
                                    )}
                                onRemoveSelectionFromCustomBlock={(
                                    id: string,
                                ) =>
                                    runAction(() =>
                                        actions.removeFromCustomBlock(id),
                                    )}
                            />
                        </div>
                    {/if}
                </details>
            {/if}
        </div>
    </div>
{/if}
