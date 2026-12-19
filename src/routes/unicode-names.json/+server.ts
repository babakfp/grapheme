import names from "@unicode/unicode-18.0.0/Names/index.mjs"

export const prerender = true

export const GET = () =>
    new Response(JSON.stringify([...names]), {
        headers: { "content-type": "application/json; charset=utf-8" },
    })
