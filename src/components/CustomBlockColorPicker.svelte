<script lang="ts">
    import { Menu } from "@ark-ui/svelte/menu"
    import { Portal } from "@ark-ui/svelte/portal"
    import IconCaretDownRegular from "phosphor-icons-svelte/IconCaretDownRegular.svelte"
    import CustomBlockColorSwatch from "#/components/CustomBlockColorSwatch.svelte"
    import {
        customBlockColors,
        getCustomBlockColorLabel,
        type CustomBlockColorToken,
    } from "#/lib/custom-blocks.ts"

    let {
        availableColors,
        value,
        label,
        size = "full",
        onSelect,
    }: {
        availableColors: readonly CustomBlockColorToken[]
        value: CustomBlockColorToken
        label: string
        size?: "compact" | "full"
        onSelect: (color: CustomBlockColorToken) => void
    } = $props()

    let isOpen = $state(false)

    const selectedColorLabel = $derived(getCustomBlockColorLabel(value))
</script>

<Menu.Root bind:open={isOpen}>
    <Menu.Trigger
        class={[
            "outline-none",
            size === "full" ?
                "flex h-10 w-full items-center justify-start gap-2 border border-gray-700 bg-gray-950 px-2 text-left text-sm text-gray-50 hover:border-gray-500 focus-visible:border-gray-400 focus-visible:outline-1 focus-visible:outline-gray-400"
            :   "grid size-9 shrink-0 place-items-center text-gray-400 hover:text-gray-50 focus-visible:ring-1 focus-visible:ring-gray-300",
        ]}
        aria-label={`${label}: ${selectedColorLabel}`}
        title={`${label}: ${selectedColorLabel}`}
    >
        {#if size === "full"}
            <span
                class="size-4 shrink-0 border border-gray-600 bg-(--selected-color)"
                style:--selected-color={value}
            ></span>
            <span class="min-w-0 flex-1 truncate">{selectedColorLabel}</span>
            <IconCaretDownRegular
                class={[
                    "size-3 shrink-0 transition-transform",
                    { "rotate-180": isOpen },
                ]}
            />
        {:else}
            <span
                class="size-3 bg-(--selected-color)"
                style:--selected-color={value}
            ></span>
        {/if}
    </Menu.Trigger>
    <Portal>
        <Menu.Positioner class="z-90">
            <Menu.Content
                class={[
                    "max-h-64 overflow-y-auto border border-gray-800 bg-gray-900 p-1 text-gray-50 shadow-lg",
                    size === "full" ? "min-w-48" : "w-48",
                ]}
                aria-label={`${label} options`}
            >
                {#each customBlockColors as color (color.token)}
                    {@const available =
                        color.token === value
                        || availableColors.includes(color.token)}
                    <Menu.Item
                        value={color.token}
                        disabled={!available}
                        onSelect={() => onSelect(color.token)}
                        class="flex w-full cursor-default items-center p-0 text-left outline-none data-[disabled]:cursor-not-allowed data-[highlighted]:bg-gray-800"
                    >
                        <CustomBlockColorSwatch
                            {color}
                            selected={color.token === value}
                            {available}
                        />
                    </Menu.Item>
                {/each}
            </Menu.Content>
        </Menu.Positioner>
    </Portal>
</Menu.Root>
