<script lang="ts">
    import UnicodeExplorer from "#/components/UnicodeExplorer.svelte"
    import type { PageProps } from "./$types"

    let { data }: PageProps = $props()
</script>

<svelte:head>
    <title>Grapheme — Unicode Explorer v18.0.0</title>
</svelte:head>

<UnicodeExplorer
    panels={data.panels}
    categoryRanges={data.categoryRanges}
    scriptSections={data.scriptSections}
    symbolSections={data.symbolSections}
/>
