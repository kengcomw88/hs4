import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getPool } from './db';
import type {
  DocumentRecord,
  SectionRecord,
  SectionWithSubSections,
  SubSectionRecord,
  TopicDetailResponse,
  TopicRecord,
  UserRecord,
} from './types';

/* -------------------------------------------------------------------------- */
/*                                   TOPICS                                   */
/* -------------------------------------------------------------------------- */

export async function listTopics(): Promise<TopicRecord[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT t.topic_id, t.topic, COUNT(d.id) AS document_count
     FROM topic t
     LEFT JOIN documents d ON t.topic_id = d.topic_id
     GROUP BY t.topic_id, t.topic
     ORDER BY t.topic_id ASC`
  );
  return rows.map((r) => ({
    topic_id: Number(r.topic_id),
    topic: String(r.topic),
    document_count: Number(r.document_count ?? 0),
  }));
}

export async function getTopicById(topicId: number): Promise<TopicRecord | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    'SELECT topic_id, topic FROM topic WHERE topic_id = ? LIMIT 1',
    [topicId]
  );
  if (!rows.length) return null;
  return { topic_id: Number(rows[0].topic_id), topic: String(rows[0].topic) };
}

export async function getTopicDetail(topicId: number): Promise<TopicDetailResponse | null> {
  const topic = await getTopicById(topicId);
  if (!topic) return null;

  const pool = getPool();
  const [sectionRows] = await pool.query<RowDataPacket[]>(
    'SELECT section_id, section FROM section WHERE topic_id = ? ORDER BY section_id ASC',
    [topicId]
  );

  const [subRows] = await pool.query<RowDataPacket[]>(
    `SELECT ss.subsec_id, ss.sub_section, ss.section_id, ss.topic_id
     FROM sub_section ss
     INNER JOIN section s ON ss.section_id = s.section_id
     WHERE s.topic_id = ?
     ORDER BY ss.section_id ASC, ss.subsec_id ASC`,
    [topicId]
  );

  const [docRows] = await pool.query<RowDataPacket[]>(
    `SELECT id, title, filename, subsec_id, topic_id, section_id, uploaded_by, upload_date
     FROM documents
     WHERE topic_id = ?
     ORDER BY upload_date DESC, id DESC`,
    [topicId]
  );

  const docsBySub = new Map<number, DocumentRecord[]>();
  for (const d of docRows) {
    const sid = Number(d.subsec_id);
    const list = docsBySub.get(sid) ?? [];
    list.push({
      id: Number(d.id),
      title: String(d.title),
      filename: String(d.filename),
      subsec_id: sid,
      topic_id: Number(d.topic_id),
      section_id: Number(d.section_id),
      uploaded_by: d.uploaded_by != null ? Number(d.uploaded_by) : null,
      upload_date: d.upload_date instanceof Date ? d.upload_date.toISOString() : String(d.upload_date ?? ''),
    });
    docsBySub.set(sid, list);
  }

  const subsBySection = new Map<number, SubSectionRecord[]>();
  for (const ss of subRows) {
    const secId = Number(ss.section_id);
    const subId = Number(ss.subsec_id);
    const docs = docsBySub.get(subId) ?? [];
    const list = subsBySection.get(secId) ?? [];
    list.push({
      subsec_id: subId,
      sub_section: String(ss.sub_section),
      topic_id: Number(ss.topic_id),
      section_id: secId,
      document_count: docs.length,
      documents: docs,
    });
    subsBySection.set(secId, list);
  }

  const sections: SectionWithSubSections[] = sectionRows.map((s) => {
    const secId = Number(s.section_id);
    return {
      section_id: secId,
      section_name: String(s.section),
      sub_sections: subsBySection.get(secId) ?? [],
    };
  });

  return { topic, sections };
}

export async function createTopic(name: string): Promise<TopicRecord> {
  const pool = getPool();
  const [dup] = await pool.query<RowDataPacket[]>('SELECT topic_id FROM topic WHERE topic = ? LIMIT 1', [name]);
  if (dup.length) throw new Error('DUPLICATE');

  const [res] = await pool.query<ResultSetHeader>('INSERT INTO topic (topic) VALUES (?)', [name]);
  return { topic_id: res.insertId, topic: name };
}

export async function updateTopic(topicId: number, name: string): Promise<TopicRecord | null> {
  const pool = getPool();
  const [dup] = await pool.query<RowDataPacket[]>(
    'SELECT topic_id FROM topic WHERE topic = ? AND topic_id != ? LIMIT 1',
    [name, topicId]
  );
  if (dup.length) throw new Error('DUPLICATE');

  const [res] = await pool.query<ResultSetHeader>('UPDATE topic SET topic = ? WHERE topic_id = ?', [name, topicId]);
  if (res.affectedRows === 0) return null;
  return { topic_id: topicId, topic: name };
}

export async function deleteTopic(topicId: number): Promise<boolean> {
  const pool = getPool();
  const [usage] = await pool.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS cnt FROM section WHERE topic_id = ?',
    [topicId]
  );
  if (Number(usage[0]?.cnt ?? 0) > 0) throw new Error('IN_USE');

  const [res] = await pool.query<ResultSetHeader>('DELETE FROM topic WHERE topic_id = ?', [topicId]);
  return res.affectedRows > 0;
}

/* -------------------------------------------------------------------------- */
/*                                  SECTIONS                                  */
/* -------------------------------------------------------------------------- */

export async function listSections(topicId?: number): Promise<SectionRecord[]> {
  const pool = getPool();
  const sql = topicId
    ? `SELECT s.section_id, s.section, s.topic_id, t.topic
       FROM section s LEFT JOIN topic t ON s.topic_id = t.topic_id
       WHERE s.topic_id = ? ORDER BY s.section_id ASC`
    : `SELECT s.section_id, s.section, s.topic_id, t.topic
       FROM section s LEFT JOIN topic t ON s.topic_id = t.topic_id
       ORDER BY s.section_id ASC`;
  const [rows] = await pool.query<RowDataPacket[]>(sql, topicId ? [topicId] : []);
  return rows.map((r) => ({
    section_id: Number(r.section_id),
    section: String(r.section),
    topic_id: Number(r.topic_id),
    topic: r.topic ? String(r.topic) : 'ไม่ระบุ',
  }));
}

export async function createSection(name: string, topicId: number): Promise<SectionRecord> {
  const pool = getPool();
  const [dup] = await pool.query<RowDataPacket[]>('SELECT section_id FROM section WHERE section = ? LIMIT 1', [name]);
  if (dup.length) throw new Error('DUPLICATE');

  const [res] = await pool.query<ResultSetHeader>('INSERT INTO section (section, topic_id) VALUES (?, ?)', [
    name,
    topicId,
  ]);
  return { section_id: res.insertId, section: name, topic_id: topicId };
}

export async function updateSection(sectionId: number, name: string, topicId: number): Promise<SectionRecord | null> {
  const pool = getPool();
  const [dup] = await pool.query<RowDataPacket[]>(
    'SELECT section_id FROM section WHERE section = ? AND section_id != ? LIMIT 1',
    [name, sectionId]
  );
  if (dup.length) throw new Error('DUPLICATE');

  const [res] = await pool.query<ResultSetHeader>(
    'UPDATE section SET section = ?, topic_id = ? WHERE section_id = ?',
    [name, topicId, sectionId]
  );
  if (res.affectedRows === 0) return null;
  return { section_id: sectionId, section: name, topic_id: topicId };
}

export async function deleteSection(sectionId: number): Promise<boolean> {
  const pool = getPool();
  const [usage] = await pool.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS cnt FROM sub_section WHERE section_id = ?',
    [sectionId]
  );
  if (Number(usage[0]?.cnt ?? 0) > 0) throw new Error('IN_USE');

  const [res] = await pool.query<ResultSetHeader>('DELETE FROM section WHERE section_id = ?', [sectionId]);
  return res.affectedRows > 0;
}

/* -------------------------------------------------------------------------- */
/*                                SUB-SECTIONS                                */
/* -------------------------------------------------------------------------- */

export async function listSubSections(filters?: { topicId?: number; sectionId?: number }): Promise<SubSectionRecord[]> {
  const pool = getPool();
  const conds: string[] = [];
  const params: number[] = [];
  if (filters?.topicId) {
    conds.push('ss.topic_id = ?');
    params.push(filters.topicId);
  }
  if (filters?.sectionId) {
    conds.push('ss.section_id = ?');
    params.push(filters.sectionId);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT ss.subsec_id, ss.sub_section, ss.topic_id, ss.section_id, t.topic, s.section
     FROM sub_section ss
     LEFT JOIN topic t ON ss.topic_id = t.topic_id
     LEFT JOIN section s ON ss.section_id = s.section_id
     ${where}
     ORDER BY ss.subsec_id DESC`,
    params
  );
  return rows.map((r) => ({
    subsec_id: Number(r.subsec_id),
    sub_section: String(r.sub_section),
    topic_id: Number(r.topic_id),
    section_id: Number(r.section_id),
    topic: r.topic ? String(r.topic) : '-',
    section: r.section ? String(r.section) : '-',
  }));
}

export async function getSubSectionById(subsecId: number): Promise<SubSectionRecord | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT ss.subsec_id, ss.sub_section, ss.topic_id, ss.section_id, t.topic, s.section
     FROM sub_section ss
     LEFT JOIN section s ON ss.section_id = s.section_id
     LEFT JOIN topic t ON s.topic_id = t.topic_id
     WHERE ss.subsec_id = ? LIMIT 1`,
    [subsecId]
  );
  if (!rows.length) return null;
  const r = rows[0];
  return {
    subsec_id: Number(r.subsec_id),
    sub_section: String(r.sub_section),
    topic_id: Number(r.topic_id),
    section_id: Number(r.section_id),
    topic: r.topic ? String(r.topic) : '-',
    section: r.section ? String(r.section) : '-',
  };
}

export async function verifySubSectionHierarchy(
  subsecId: number,
  sectionId: number,
  topicId: number
): Promise<boolean> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT ss.subsec_id
     FROM sub_section ss
     INNER JOIN section s ON ss.section_id = s.section_id
     INNER JOIN topic t ON s.topic_id = t.topic_id
     WHERE ss.subsec_id = ? AND ss.section_id = ? AND s.topic_id = ?
     LIMIT 1`,
    [subsecId, sectionId, topicId]
  );
  return rows.length > 0;
}

export async function createSubSection(name: string, topicId: number, sectionId: number): Promise<SubSectionRecord> {
  const pool = getPool();
  const [dup] = await pool.query<RowDataPacket[]>(
    'SELECT subsec_id FROM sub_section WHERE sub_section = ? LIMIT 1',
    [name]
  );
  if (dup.length) throw new Error('DUPLICATE');

  const [res] = await pool.query<ResultSetHeader>(
    'INSERT INTO sub_section (sub_section, topic_id, section_id) VALUES (?, ?, ?)',
    [name, topicId, sectionId]
  );
  return { subsec_id: res.insertId, sub_section: name, topic_id: topicId, section_id: sectionId };
}

export async function updateSubSection(
  subsecId: number,
  name: string,
  topicId: number,
  sectionId: number
): Promise<SubSectionRecord | null> {
  const pool = getPool();
  const [dup] = await pool.query<RowDataPacket[]>(
    'SELECT subsec_id FROM sub_section WHERE sub_section = ? AND subsec_id != ? LIMIT 1',
    [name, subsecId]
  );
  if (dup.length) throw new Error('DUPLICATE');

  const [res] = await pool.query<ResultSetHeader>(
    'UPDATE sub_section SET sub_section = ?, topic_id = ?, section_id = ? WHERE subsec_id = ?',
    [name, topicId, sectionId, subsecId]
  );
  if (res.affectedRows === 0) return null;
  return { subsec_id: subsecId, sub_section: name, topic_id: topicId, section_id: sectionId };
}

export async function deleteSubSection(subsecId: number): Promise<boolean> {
  const pool = getPool();
  const [usage] = await pool.query<RowDataPacket[]>(
    'SELECT COUNT(*) AS cnt FROM documents WHERE subsec_id = ?',
    [subsecId]
  );
  if (Number(usage[0]?.cnt ?? 0) > 0) throw new Error('IN_USE');

  const [res] = await pool.query<ResultSetHeader>('DELETE FROM sub_section WHERE subsec_id = ?', [subsecId]);
  return res.affectedRows > 0;
}

/* -------------------------------------------------------------------------- */
/*                                 DOCUMENTS                                  */
/* -------------------------------------------------------------------------- */

export async function listDocuments(filters?: {
  topicId?: number;
  sectionId?: number;
  subsecId?: number;
}): Promise<DocumentRecord[]> {
  const conds: string[] = [];
  const params: number[] = [];
  if (filters?.topicId) {
    conds.push('topic_id = ?');
    params.push(filters.topicId);
  }
  if (filters?.sectionId) {
    conds.push('section_id = ?');
    params.push(filters.sectionId);
  }
  if (filters?.subsecId) {
    conds.push('subsec_id = ?');
    params.push(filters.subsecId);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT id, title, filename, subsec_id, topic_id, section_id, uploaded_by, upload_date
     FROM documents ${where} ORDER BY upload_date DESC, id DESC`,
    params
  );
  return rows.map((d) => ({
    id: Number(d.id),
    title: String(d.title),
    filename: String(d.filename),
    subsec_id: Number(d.subsec_id),
    topic_id: Number(d.topic_id),
    section_id: Number(d.section_id),
    uploaded_by: d.uploaded_by != null ? Number(d.uploaded_by) : null,
    upload_date: d.upload_date instanceof Date ? d.upload_date.toISOString() : String(d.upload_date ?? ''),
  }));
}

export async function getDocumentById(docId: number): Promise<DocumentRecord | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    'SELECT id, title, filename, subsec_id, topic_id, section_id, uploaded_by, upload_date FROM documents WHERE id = ? LIMIT 1',
    [docId]
  );
  if (!rows.length) return null;
  const d = rows[0];
  return {
    id: Number(d.id),
    title: String(d.title),
    filename: String(d.filename),
    subsec_id: Number(d.subsec_id),
    topic_id: Number(d.topic_id),
    section_id: Number(d.section_id),
    uploaded_by: d.uploaded_by != null ? Number(d.uploaded_by) : null,
    upload_date: d.upload_date instanceof Date ? d.upload_date.toISOString() : String(d.upload_date ?? ''),
  };
}

export async function createDocument(input: {
  title: string;
  filename: string;
  subsec_id: number;
  topic_id: number;
  section_id: number;
  uploaded_by: number;
}): Promise<DocumentRecord> {
  const [res] = await getPool().query<ResultSetHeader>(
    `INSERT INTO documents (title, filename, subsec_id, topic_id, section_id, uploaded_by, upload_date)
     VALUES (?, ?, ?, ?, ?, ?, NOW())`,
    [input.title, input.filename, input.subsec_id, input.topic_id, input.section_id, input.uploaded_by]
  );
  return {
    id: res.insertId,
    ...input,
    upload_date: new Date().toISOString(),
  };
}

export async function deleteDocument(docId: number): Promise<DocumentRecord | null> {
  const existing = await getDocumentById(docId);
  if (!existing) return null;

  const [res] = await getPool().query<ResultSetHeader>('DELETE FROM documents WHERE id = ?', [docId]);
  return res.affectedRows > 0 ? existing : null;
}

/* -------------------------------------------------------------------------- */
/*                                   USERS                                    */
/* -------------------------------------------------------------------------- */

export async function findActiveUserByUsername(username: string): Promise<UserRecord | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    "SELECT id, username, fullname, role, status, password FROM users WHERE status = '1' AND username = ? LIMIT 1",
    [username]
  );
  if (!rows.length) return null;
  const r = rows[0];
  return {
    id: Number(r.id),
    username: String(r.username),
    fullname: String(r.fullname),
    password: String(r.password),
    role: r.role === 'admin' ? 'admin' : 'user',
    status: String(r.status),
  };
}

export async function listUsers(): Promise<Omit<UserRecord, 'password'>[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    'SELECT id, username, fullname, role, status FROM users ORDER BY id DESC'
  );
  return rows.map((r) => ({
    id: Number(r.id),
    username: String(r.username),
    fullname: String(r.fullname),
    role: r.role === 'admin' ? 'admin' : 'user',
    status: String(r.status),
  }));
}

export async function getUserById(userId: number): Promise<Omit<UserRecord, 'password'> | null> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    'SELECT id, username, fullname, role, status FROM users WHERE id = ? LIMIT 1',
    [userId]
  );
  if (!rows.length) return null;
  const r = rows[0];
  return {
    id: Number(r.id),
    username: String(r.username),
    fullname: String(r.fullname),
    role: r.role === 'admin' ? 'admin' : 'user',
    status: String(r.status),
  };
}

export async function createUser(input: {
  username: string;
  fullname: string;
  passwordHash: string;
  role: 'admin' | 'user';
  status: string;
}): Promise<Omit<UserRecord, 'password'>> {
  const pool = getPool();
  const [dup] = await pool.query<RowDataPacket[]>('SELECT id FROM users WHERE username = ? LIMIT 1', [input.username]);
  if (dup.length) throw new Error('DUPLICATE');

  const [res] = await pool.query<ResultSetHeader>(
    'INSERT INTO users (username, fullname, password, role, status) VALUES (?, ?, ?, ?, ?)',
    [input.username, input.fullname, input.passwordHash, input.role, input.status]
  );
  return {
    id: res.insertId,
    username: input.username,
    fullname: input.fullname,
    role: input.role,
    status: input.status,
  };
}

export async function updateUser(
  userId: number,
  input: {
    fullname: string;
    passwordHash?: string;
    role: 'admin' | 'user';
    status: string;
  }
): Promise<Omit<UserRecord, 'password'> | null> {
  const pool = getPool();
  if (input.passwordHash) {
    const [res] = await pool.query<ResultSetHeader>(
      'UPDATE users SET fullname = ?, password = ?, role = ?, status = ? WHERE id = ?',
      [input.fullname, input.passwordHash, input.role, input.status, userId]
    );
    if (res.affectedRows === 0) return null;
  } else {
    const [res] = await pool.query<ResultSetHeader>(
      'UPDATE users SET fullname = ?, role = ?, status = ? WHERE id = ?',
      [input.fullname, input.role, input.status, userId]
    );
    if (res.affectedRows === 0) return null;
  }
  return getUserById(userId);
}

export async function deleteUser(userId: number): Promise<boolean> {
  const [res] = await getPool().query<ResultSetHeader>('DELETE FROM users WHERE id = ?', [userId]);
  return res.affectedRows > 0;
}
