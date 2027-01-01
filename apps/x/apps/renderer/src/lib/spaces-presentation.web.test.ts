import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The web app's blob URLs (2026-10-12): the org's own Harbor blob route, which
// the session cookie authorizes, in place of the desktop's app://space-blob.
// LOCAL_RUNTIME is read as feature-flags loads, so the module loads fresh
// under the browser host's flags.

describe('blob URLs in the web app', () => {
    beforeEach(() => {
        vi.resetModules()
        window.featureFlags = { spaces: true, localRuntime: false }
    })
    afterEach(() => {
        delete window.featureFlags
        vi.resetModules()
    })

    const hash = 'a'.repeat(64)
    const SPACE = '01ARZ3NDEKTSV4RRFFQ69G5FAV'

    it('are the org’s own Harbor URLs', async () => {
        const { blobAppUrl, isBlobAppUrl, registerOrgOrigin } = await import('./spaces-presentation')
        registerOrgOrigin('org-1', 'https://acme.spaces.test/')
        const url = blobAppUrl({ orgId: 'org-1', spaceId: SPACE }, hash, { thumb: 64 })
        expect(url).toBe(`https://acme.spaces.test/v1/spaces/${SPACE}/blobs/${hash}?thumb=64`)
        expect(isBlobAppUrl(url)).toBe(true)
        expect(isBlobAppUrl(`app://space-blob/org-1/${SPACE}/${hash}`)).toBe(false)
        expect(isBlobAppUrl(`https://elsewhere.test/v1/spaces/${SPACE}/blobs/${hash}`)).toBe(false)
    })

    it('parse back into their parts, the org found by its origin', async () => {
        const { blobAppUrl, parseBlobAppUrl, registerOrgOrigin } = await import('./spaces-presentation')
        registerOrgOrigin('org-1', 'https://acme.spaces.test')
        expect(parseBlobAppUrl(blobAppUrl({ orgId: 'org-1', spaceId: SPACE }, hash))).toEqual({ orgId: 'org-1', spaceId: SPACE, hash })
    })

    it('are what wire blob links in a body rewrite to', async () => {
        const { rewriteBlobLinks, registerOrgOrigin } = await import('./spaces-presentation')
        registerOrgOrigin('acme', 'https://acme.spaces.test')
        const body = `[https://acme.spaces.test/s/${SPACE}/b/${hash}?name=x.png]`
        expect(rewriteBlobLinks(body, { orgId: 'acme', orgAddress: 'acme.spaces.test', spaceId: SPACE } as never))
            .toContain(`https://acme.spaces.test/v1/spaces/${SPACE}/blobs/${hash}`)
    })

    it('rewrites http and https wire blob links for self-hosted org addresses only', async () => {
        const { rewriteBlobLinks, registerOrgOrigin } = await import('./spaces-presentation')
        registerOrgOrigin('dev', 'http://10.126.126.56:5174')
        const refs = { orgId: 'dev', orgAddress: '10.126.126.56:5174', spaceId: SPACE } as never
        const httpsWire = `![shot.png](https://10.126.126.56:5174/s/${SPACE}/b/${hash}?name=shot.png&w=1440&h=900)`
        const httpWire = `![shot.png](http://10.126.126.56:5174/s/${SPACE}/b/${hash}?name=shot.png&w=1440&h=900)`
        const foreign = `![x.png](http://evil.example/s/${SPACE}/b/${hash}?name=x.png)`
        expect(rewriteBlobLinks(httpsWire, refs)).toBe(`![shot.png](http://10.126.126.56:5174/v1/spaces/${SPACE}/blobs/${hash}?name=shot.png&w=1440&h=900)`)
        expect(rewriteBlobLinks(httpWire, refs)).toBe(`![shot.png](http://10.126.126.56:5174/v1/spaces/${SPACE}/blobs/${hash}?name=shot.png&w=1440&h=900)`)
        expect(rewriteBlobLinks(foreign, refs)).toBe(foreign)
    })

    it('are read with the session cookie', async () => {
        const { fetchBlob } = await import('./spaces-presentation')
        const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('x'))
        await fetchBlob('https://acme.spaces.test/v1/spaces/S/blobs/h')
        expect(fetchSpy.mock.calls[0]![1]).toMatchObject({ credentials: 'include' })
        fetchSpy.mockRestore()
    })
})
