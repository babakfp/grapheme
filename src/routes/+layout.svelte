<script lang="ts">
    import "#/app.css"
    import "#/fonts.css"
    import IconDark from "#/assets/IconDark.svg"
    import IconDarkDev from "#/assets/IconDarkDev.svg"
    import IconLight from "#/assets/IconLight.svg"
    import IconLightDev from "#/assets/IconLightDev.svg"
    import ToastRegion from "#/components/ToastRegion.svelte"
    import type { LayoutProps } from "./$types"

    let { children }: LayoutProps = $props()
</script>

<svelte:head>
    <link
        rel="icon"
        href={import.meta.env.DEV ? IconLightDev : IconLight}
        media="(prefers-color-scheme: dark)"
    />
    <link
        rel="icon"
        href={import.meta.env.DEV ? IconDarkDev : IconDark}
        media="(prefers-color-scheme: light)"
    />
</svelte:head>

{@render children()}

<ToastRegion />
