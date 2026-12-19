<script lang="ts">
    import { Menu } from "@ark-ui/svelte/menu"
    import IconCaretDownRegular from "phosphor-icons-svelte/IconCaretDownRegular.svelte"
    import Button from "#/components/Button.svelte"
    import type { CustomBlock } from "#/lib/custom-blocks.ts"

    let {
        customBlocks,
        matchingBlocks,
        canCreateCustomBlock,
        clickOnly = false,
        onCreateCustomBlock,
        onAddSelectionToCustomBlock,
        onRemoveSelectionFromCustomBlock,
    }: {
        customBlocks: CustomBlock[]
        matchingBlocks: CustomBlock[]
        canCreateCustomBlock: boolean
        clickOnly?: boolean
        onCreateCustomBlock: () => void
        onAddSelectionToCustomBlock: (id: string) => void
        onRemoveSelectionFromCustomBlock: (id: string) => void
    } = $props()
</script>

{#if clickOnly}
    <details>
        <summary
            class="flex cursor-pointer list-none items-center justify-between gap-2 px-2 py-2 text-xs outline-none hover:bg-gray-800 focus-visible:outline-1 focus-visible:outline-gray-500 [&::-webkit-details-marker]:hidden"
        >
            Custom blocks…
            <IconCaretDownRegular class="size-3 -rotate-90" />
        </summary>
        <div class="grid gap-1 py-1 pl-3">
            <Button
                variant="ghost"
                class="w-full justify-start"
                disabled={!canCreateCustomBlock}
                onclick={onCreateCustomBlock}
            >
                Create new block…
            </Button>
            {#if customBlocks.length > 0}
                <details>
                    <summary
                        class="flex cursor-pointer list-none items-center justify-between gap-2 px-2 py-2 text-xs outline-none hover:bg-gray-800 focus-visible:outline-1 focus-visible:outline-gray-500 [&::-webkit-details-marker]:hidden"
                    >
                        Add selection to
                        <IconCaretDownRegular class="size-3 -rotate-90" />
                    </summary>
                    <div class="grid gap-1 py-1 pl-3">
                        {#each customBlocks as block (block.id)}
                            <Button
                                variant="ghost"
                                class="w-full justify-start"
                                onclick={() =>
                                    onAddSelectionToCustomBlock(block.id)}
                            >
                                <span
                                    class="size-2.5 bg-(--block-color)"
                                    style:--block-color={`var(--color-${block.color})`}
                                ></span>
                                {block.name || "Untitled custom block"}
                            </Button>
                        {/each}
                    </div>
                </details>
                {#if matchingBlocks.length > 0}
                    <details>
                        <summary
                            class="flex cursor-pointer list-none items-center justify-between gap-2 px-2 py-2 text-xs outline-none hover:bg-gray-800 focus-visible:outline-1 focus-visible:outline-gray-500 [&::-webkit-details-marker]:hidden"
                        >
                            Remove selection from
                            <IconCaretDownRegular class="size-3 -rotate-90" />
                        </summary>
                        <div class="grid gap-1 py-1 pl-3">
                            {#each matchingBlocks as block (block.id)}
                                <Button
                                    variant="ghost"
                                    class="w-full justify-start"
                                    onclick={() =>
                                        onRemoveSelectionFromCustomBlock(
                                            block.id,
                                        )}
                                >
                                    <span
                                        class="size-2.5 bg-(--block-color)"
                                        style:--block-color={`var(--color-${block.color})`}
                                    ></span>
                                    {block.name || "Untitled custom block"}
                                </Button>
                            {/each}
                        </div>
                    </details>
                {/if}
            {/if}
        </div>
    </details>
{:else}
    <Menu.Root>
        <Menu.TriggerItem
            class="flex cursor-default items-center justify-between gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
        >
            Custom blocks…
            <IconCaretDownRegular class="size-3 -rotate-90" />
        </Menu.TriggerItem>
        <Menu.Positioner class="z-50">
            <Menu.Content
                class="max-h-96 min-w-56 overflow-y-auto border border-gray-800 bg-gray-900 p-1 text-gray-50 shadow-lg"
            >
                <Menu.Item
                    value="create-custom-block"
                    disabled={!canCreateCustomBlock}
                    onSelect={onCreateCustomBlock}
                    class="flex cursor-default items-center px-2 py-2 text-xs outline-none data-[disabled]:opacity-50 data-[highlighted]:bg-gray-800"
                >
                    Create new block…
                </Menu.Item>
                {#if customBlocks.length > 0}
                    <Menu.Separator class="my-1 h-px bg-gray-800" />
                    <Menu.Root>
                        <Menu.TriggerItem
                            class="flex cursor-default items-center justify-between gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                        >
                            Add selection to
                            <IconCaretDownRegular class="size-3 -rotate-90" />
                        </Menu.TriggerItem>
                        <Menu.Positioner class="z-50">
                            <Menu.Content
                                class="max-h-96 min-w-56 overflow-y-auto border border-gray-800 bg-gray-900 p-1 text-gray-50 shadow-lg"
                            >
                                {#each customBlocks as block (block.id)}
                                    <Menu.Item
                                        value={`add-to-${block.id}`}
                                        onSelect={() =>
                                            onAddSelectionToCustomBlock(
                                                block.id,
                                            )}
                                        class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                                    >
                                        <span
                                            class="size-2.5 bg-(--block-color)"
                                            style:--block-color={`var(--color-${block.color})`}
                                        ></span>
                                        {block.name || "Untitled custom block"}
                                    </Menu.Item>
                                {/each}
                            </Menu.Content>
                        </Menu.Positioner>
                    </Menu.Root>
                    {#if matchingBlocks.length > 0}
                        <Menu.Root>
                            <Menu.TriggerItem
                                class="flex cursor-default items-center justify-between gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                            >
                                Remove selection from
                                <IconCaretDownRegular
                                    class="size-3 -rotate-90"
                                />
                            </Menu.TriggerItem>
                            <Menu.Positioner class="z-50">
                                <Menu.Content
                                    class="max-h-96 min-w-56 overflow-y-auto border border-gray-800 bg-gray-900 p-1 text-gray-50 shadow-lg"
                                >
                                    {#each matchingBlocks as block (block.id)}
                                        <Menu.Item
                                            value={`remove-from-${block.id}`}
                                            onSelect={() =>
                                                onRemoveSelectionFromCustomBlock(
                                                    block.id,
                                                )}
                                            class="flex cursor-default items-center gap-2 px-2 py-2 text-xs outline-none data-[highlighted]:bg-gray-800"
                                        >
                                            <span
                                                class="size-2.5 bg-(--block-color)"
                                                style:--block-color={`var(--color-${block.color})`}
                                            ></span>
                                            {block.name
                                                || "Untitled custom block"}
                                        </Menu.Item>
                                    {/each}
                                </Menu.Content>
                            </Menu.Positioner>
                        </Menu.Root>
                    {/if}
                {/if}
            </Menu.Content>
        </Menu.Positioner>
    </Menu.Root>
{/if}
