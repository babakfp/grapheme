<script lang="ts">
    import IconCaretDownRegular from "phosphor-icons-svelte/IconCaretDownRegular.svelte"
    import IconCaretUpRegular from "phosphor-icons-svelte/IconCaretUpRegular.svelte"
    import IconTrashRegular from "phosphor-icons-svelte/IconTrashRegular.svelte"
    import CustomBlockColorPicker from "#/components/CustomBlockColorPicker.svelte"
    import {
        type CustomBlock,
        type CustomBlockColorToken,
    } from "#/lib/custom-blocks.ts"

    let {
        blocks,
        availableColors,
        onRenameBlock,
        onChangeColor,
        onMoveBlock,
        onDeleteBlock,
        onContextMenuBlock,
    }: {
        blocks: CustomBlock[]
        availableColors: CustomBlockColorToken[]
        onRenameBlock: (id: string, name: string) => void
        onChangeColor: (id: string, color: CustomBlockColorToken) => void
        onMoveBlock: (id: string, direction: "up" | "down") => void
        onDeleteBlock: (id: string) => void
        onContextMenuBlock: (event: MouseEvent, block: CustomBlock) => void
    } = $props()
</script>

<section class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-16">
        {#if blocks.length > 0}
            <div class="divide-y divide-gray-800 border-b border-gray-800">
                {#each blocks as block, index (block.id)}
                    {@const blockName =
                        block.name.trim() || "Untitled custom block"}
                    <div
                        class="p-2"
                        role="group"
                        aria-label={blockName}
                        oncontextmenu={(event) =>
                            onContextMenuBlock(event, block)}
                    >
                        <div class="flex min-w-0 items-center gap-1">
                            <CustomBlockColorPicker
                                {availableColors}
                                value={block.color}
                                label={`Color for ${blockName}`}
                                size="compact"
                                onSelect={(color: CustomBlockColorToken) =>
                                    onChangeColor(block.id, color)}
                            />
                            <input
                                class="h-9 min-w-0 flex-1 border-b border-transparent bg-transparent px-1 text-xs text-gray-50 outline-none placeholder:text-gray-500 focus-visible:border-gray-500 focus-visible:outline-1 focus-visible:outline-gray-500"
                                aria-label={`Name for ${blockName}`}
                                value={block.name}
                                maxlength="64"
                                oninput={(event) =>
                                    onRenameBlock(
                                        block.id,
                                        event.currentTarget.value,
                                    )}
                            />
                            {#if index > 0}
                                <button
                                    type="button"
                                    class="grid size-8 shrink-0 place-items-center text-gray-400 outline-none hover:text-gray-50 focus-visible:ring-1 focus-visible:ring-gray-300"
                                    aria-label={`Move ${blockName} up`}
                                    title="Move up"
                                    onclick={() => onMoveBlock(block.id, "up")}
                                >
                                    <IconCaretUpRegular class="size-4" />
                                </button>
                            {/if}
                            {#if index < blocks.length - 1}
                                <button
                                    type="button"
                                    class="grid size-8 shrink-0 place-items-center text-gray-400 outline-none hover:text-gray-50 focus-visible:ring-1 focus-visible:ring-gray-300"
                                    aria-label={`Move ${blockName} down`}
                                    title="Move down"
                                    onclick={() =>
                                        onMoveBlock(block.id, "down")}
                                >
                                    <IconCaretDownRegular class="size-4" />
                                </button>
                            {/if}
                            <span
                                class="text-2xs shrink-0 text-gray-400 tabular-nums"
                                title={`${block.codePoints.length} characters`}
                            >
                                {block.codePoints.length}
                            </span>
                            <button
                                type="button"
                                class="grid size-9 shrink-0 place-items-center text-gray-400 outline-none hover:text-red-300 focus-visible:ring-1 focus-visible:ring-gray-300"
                                aria-label={`Delete ${blockName}`}
                                title="Delete custom block"
                                onclick={() => onDeleteBlock(block.id)}
                            >
                                <IconTrashRegular class="size-4" />
                            </button>
                        </div>
                    </div>
                {/each}
            </div>
        {:else}
            <p class="px-5 py-8 text-center text-sm text-gray-400">
                Select characters, then open their context menu to create a
                custom block.
            </p>
        {/if}
    </div>
</section>
