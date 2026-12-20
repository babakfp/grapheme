<script lang="ts">
    import IconCheckRegular from "phosphor-icons-svelte/IconCheckRegular.svelte"
    import IconXRegular from "phosphor-icons-svelte/IconXRegular.svelte"
    import type { CustomBlockColorToken } from "#/lib/custom-blocks.ts"

    let {
        color,
        selected,
        available,
    }: {
        color: { token: CustomBlockColorToken; label: string }
        selected: boolean
        available: boolean
    } = $props()
</script>

<div
    class={[
        "flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs text-gray-100",
        { "bg-gray-800": selected },
    ]}
>
    <span
        class="relative grid size-5 shrink-0 place-items-center border border-gray-600 bg-(--swatch-color)"
        style:--swatch-color={color.token}
    >
        {#if !available}
            <IconXRegular class="absolute size-4 text-white drop-shadow-sm" />
        {/if}
    </span>
    <span class="min-w-0 flex-1 truncate">{color.label}</span>
    {#if selected}
        <IconCheckRegular class="size-4 shrink-0" />
    {:else if !available}
        <span class="text-2xs shrink-0 text-gray-400">In use</span>
    {/if}
</div>
