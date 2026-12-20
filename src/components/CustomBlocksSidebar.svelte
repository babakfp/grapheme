<script lang="ts">
    import IconTrashRegular from "phosphor-icons-svelte/IconTrashRegular.svelte"
    import {
        customBlockColors,
        type CustomBlock,
        type CustomBlockColorToken,
    } from "#/lib/custom-blocks.ts"

    let {
        blocks,
        availableColors,
        onRenameBlock,
        onChangeColor,
        onDeleteBlock,
        onContextMenuBlock,
    }: {
        blocks: CustomBlock[]
        availableColors: CustomBlockColorToken[]
        onRenameBlock: (id: string, name: string) => void
        onChangeColor: (id: string, color: CustomBlockColorToken) => void
        onDeleteBlock: (id: string) => void
        onContextMenuBlock: (event: MouseEvent, block: CustomBlock) => void
    } = $props()

    let openColorPickerId = $state<string>()
</script>

<section class="flex h-full min-h-0 flex-col">
    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-16">
        {#if blocks.length > 0}
            <div class="divide-y divide-gray-800 border-b border-gray-800">
                {#each blocks as block (block.id)}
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
                            <button
                                type="button"
                                class="relative grid size-9 shrink-0 place-items-center text-gray-400 outline-none hover:text-gray-50 focus-visible:ring-1 focus-visible:ring-gray-300"
                                aria-label={`Choose a color for ${blockName}`}
                                aria-expanded={openColorPickerId === block.id}
                                title="Change block color"
                                onclick={() =>
                                    (openColorPickerId =
                                        openColorPickerId === block.id ?
                                            undefined
                                        :   block.id)}
                            >
                                <span
                                    class="size-3 bg-(--block-color)"
                                    style:--block-color={block.color}
                                ></span>
                            </button>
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

                        {#if openColorPickerId === block.id}
                            <div
                                class="mt-2 grid grid-cols-8 gap-1 border-t border-gray-800 pt-2"
                                role="group"
                                aria-label={`Colors for ${blockName}`}
                            >
                                {#each customBlockColors as color (color.token)}
                                    {@const colorAvailable =
                                        color.token === block.color
                                        || availableColors.includes(
                                            color.token,
                                        )}
                                    <button
                                        type="button"
                                        disabled={!colorAvailable}
                                        class={[
                                            "grid size-8 place-items-center border border-gray-600 bg-(--swatch-color) outline-none focus-visible:ring-2 focus-visible:ring-gray-50 disabled:cursor-not-allowed disabled:opacity-30",
                                            {
                                                "ring-2 ring-gray-50":
                                                    color.token === block.color,
                                            },
                                        ]}
                                        style:--swatch-color={color.token}
                                        aria-label={colorAvailable ?
                                            `Use ${color.label}`
                                        :   `${color.label} already used`}
                                        aria-pressed={color.token
                                            === block.color}
                                        title={colorAvailable ?
                                            color.label
                                        :   `${color.label} already used`}
                                        onclick={() => {
                                            onChangeColor(block.id, color.token)
                                            openColorPickerId = undefined
                                        }}
                                    ></button>
                                {/each}
                                {#if availableColors.length === 0}
                                    <p
                                        class="col-span-8 py-1 text-xs text-gray-400"
                                    >
                                        No unused colors remain.
                                    </p>
                                {/if}
                            </div>
                        {/if}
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
