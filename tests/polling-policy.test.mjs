import test from 'node:test'
import assert from 'node:assert/strict'
import { refreshInterval, invalidationGroups, retryAfterMs } from '../src/queryPolicy.ts'

test('heavy pages, searches and settings do not repeatedly read the database', () => {
  for (const path of ['/system','/system/archive','/search?q=sea','/settings','/statuses','/custom-fields'])
    assert.equal(refreshInterval(path), false)
  assert.equal(refreshInterval('/api/categories'), 60_000)
  assert.equal(refreshInterval('/publications?ready=1'), 45_000)
  assert.equal(refreshInterval('/publications/test'), false)
})

test('temporary upload operations avoid refetching material lists; completed changes still refresh', () => {
  assert.deepEqual(invalidationGroups('/uploads', 'POST'), [])
  assert.deepEqual(invalidationGroups('/api/uploads/123', 'DELETE'), [])
  assert.deepEqual(invalidationGroups('/uploads/123/parts/2', 'PUT'), [])
  assert.deepEqual(invalidationGroups('/media/123/preview', 'PUT'), ['/system'])
  assert.deepEqual(invalidationGroups('/uploads/123/complete', 'POST'), ['/publications','/ideas','/categories','/settings','/activity','/system'])
  assert.equal(invalidationGroups('/categories/id', 'PATCH'), null)
  assert.deepEqual(invalidationGroups('/categories', 'GET'), [])
  assert.equal(retryAfterMs('60', 1000), 60_000)
  assert.equal(retryAfterMs('Thu, 01 Jan 1970 00:01:00 GMT', 1000), 59_000)
  assert.equal(retryAfterMs(null, 1000), 0)
})
