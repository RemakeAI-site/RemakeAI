import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { categoryCountsSql } from '../worker/categoryCounts.ts'

const db = () => {
  const d = new DatabaseSync(':memory:')
  for (const file of ['0001_studio.sql','0002_uploads.sql','0003_backup.sql'])
    d.exec(readFileSync(new URL('../database/migrations/'+file,import.meta.url), 'utf8'))
  d.exec("INSERT INTO publication_statuses VALUES ('draft','Draft','red',0),('ready','Ready','green',1),('published','Published','blue',2)")
  return d
}
test('category query aggregates nested visible items exactly, including empty and deleted categories', () => {
  const d = db()
  const cat = d.prepare("INSERT INTO categories(id,slug,name,parent_id,created_at,updated_at,deleted_at) VALUES (?,?,?,?,'now','now',?)")
  for (const [id,parent,deleted] of [['root',null,null],['empty',null,null],['child','root',null],['leaf','child',null],['deleted','root','then'],['cut','deleted',null]]) cat.run(id,id,id,parent,deleted)
  const pub = d.prepare("INSERT INTO publications(id,category_id,title,status_id,published_at,deleted_at,created_at,updated_at) VALUES (?,?,?,?,?,?,'now','now')")
  for (const [id,category,status,published,deleted] of [['a','root','draft',null,null],['b','leaf','ready',null,null],['c','leaf','ready','later',null],['p','child','published',null,null],['d','child','ready',null,'then'],['e','cut','ready',null,null],['f','deleted','ready',null,null],['g',null,'ready',null,null]]) pub.run(id,category,id,status,published,deleted)
  const idea = d.prepare("INSERT INTO ideas(id,category_id,title,created_at,updated_at,deleted_at) VALUES (?,?,?,'now','now',?)")
  idea.run('a','leaf','idea',null); idea.run('b','child','idea','then')
  const rows = new Map(d.prepare(categoryCountsSql).all().map(row=>[row.id,[row.total_count,row.ready_count,row.published_count,row.idea_count]]))
  assert.deepEqual(rows.get('root'), [4,1,2,1])
  assert.deepEqual(rows.get('child'), [3,1,2,1])
  assert.deepEqual(rows.get('leaf'), [2,1,1,1])
  assert.deepEqual(rows.get('empty'), [0,0,0,0])
  assert.deepEqual(rows.get('cut'), [1,1,0,0])
  assert.equal(rows.has('deleted'), false)
})

test('quota migration backfills all reserved bytes and stays exact in transactions', () => {
  const d=db()
  const asset=d.prepare("INSERT INTO media_assets(id,storage_key,original_filename,mime_type,format,file_size,sha256,media_type,preview_size,created_at,deleted_at) VALUES (?,?,'test.jpg','image/jpeg','jpg',?,?,'image',?, 'now',?)")
  const session=d.prepare("INSERT INTO upload_sessions(id,storage_key,target_type,target_id,original_filename,mime_type,media_type,format,file_size,chunk_size,status,created_at,updated_at) VALUES (?,?,'logo','studio','test.jpg','image/jpeg','image','jpg',?,10,?,'now','now')")
  asset.run('active','a',100,'a'.repeat(64),15,null)
  asset.run('trash','b',80,'a'.repeat(64),0,'earlier')
  session.run('ongoing','c',30,'uploading')
  session.run('done','d',40,'done')
  d.exec("INSERT INTO preview_uploads VALUES ('active','e',8,'now')")
  d.exec(readFileSync(new URL('../database/migrations/0004_storage_quota_counter.sql',import.meta.url),'utf8'))
  const queried=()=>d.prepare("SELECT used_bytes FROM studio_storage_quota WHERE id=1").get().used_bytes
  const exact=()=>d.prepare("SELECT COALESCE((SELECT SUM(file_size+preview_size) FROM media_assets),0)+COALESCE((SELECT SUM(file_size) FROM upload_sessions WHERE status!='done'),0)+COALESCE((SELECT SUM(size) FROM preview_uploads),0) AS bytes").get().bytes
  assert.equal(queried(),233)
  d.exec("BEGIN; UPDATE upload_sessions SET status='done' WHERE id='ongoing'")
  asset.run('completed','f',30,'b'.repeat(64),0,null)
  d.exec("UPDATE media_assets SET preview_size=23 WHERE id='active'; DELETE FROM preview_uploads WHERE media_id='active'; COMMIT")
  assert.equal(queried(),233)
  d.exec("BEGIN; DELETE FROM media_assets WHERE id='trash'; DELETE FROM upload_sessions WHERE id='done'; ROLLBACK")
  assert.equal(queried(),233)
  d.exec("DELETE FROM media_assets WHERE id='trash'; INSERT INTO preview_uploads VALUES ('completed','g',5,'now'); UPDATE preview_uploads SET size=9 WHERE media_id='completed'; UPDATE upload_sessions SET status='sealing',file_size=65 WHERE id='done'")
  assert.equal(queried(),exact())
  assert.equal(queried(),227)
  d.close()
})
