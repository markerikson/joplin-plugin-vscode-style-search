import { expect, test, vi } from 'vitest'

import type { PostMessageTarget } from './shared/channelRpc'

const storedNote = { id: 'n1', title: 'Note', body: 'text', parent_id: 'f1', created_time: 100, updated_time: 200 }

vi.mock('api', () => ({
  default: {
    plugins: { register: () => {} },
    data: {
      get: async (path: string[], { fields = [] }: { fields?: string[] }) => {
        const items =
          path[0] === 'search'
            ? [Object.fromEntries(Object.entries(storedNote).filter(([field]) => fields.includes(field)))]
            : [{ id: 'f1', parent_id: '', title: 'Work' }]
        return { items, has_more: false }
      },
    },
  },
}))

test('search returns the updated time of each note', async () => {
  const { createRpcServer } = await import('./index')

  const response = await new Promise<{ payload: { result: { notes: object[] } } }>((resolve) => {
    let send: Parameters<PostMessageTarget['onMessage']>[0]
    const target: PostMessageTarget = {
      postMessage: async (message) => resolve(message),
      onMessage: (listener) => {
        send = listener
      },
    }
    createRpcServer(target).start()
    send({
      source: target,
      data: {
        type: '@channel-rpc/REQUEST',
        channelId: 'channel-1',
        payload: { jsonrpc: '2.0', id: '1', method: 'search', params: [{ searchText: 'text' }] },
      },
    })
  })

  expect(response.payload.result.notes).toEqual([storedNote])
})
