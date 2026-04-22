import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  collection, 
  getDocs,
  DocumentData,
  WithFieldValue
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { z } from 'zod';

export class FirestoreService<T extends z.ZodRawShape> {
  constructor(private collectionName: string, private schema: z.ZodObject<T>) {}

  async get(id: string): Promise<z.infer<typeof this.schema> | null> {
    const docRef = doc(db, this.collectionName, id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    
    const result = this.schema.safeParse({ id: snap.id, ...snap.data() });
    if (!result.success) throw new Error(`Data validation failed for ${this.collectionName}/${id}: ${result.error.message}`);
    
    return result.data;
  }

  async create(id: string, data: WithFieldValue<z.infer<typeof this.schema>>): Promise<void> {
    const result = this.schema.safeParse(data);
    if (!result.success) throw new Error(`Invalid data structure for ${this.collectionName}: ${result.error.message}`);
    
    await setDoc(doc(db, this.collectionName, id), result.data as DocumentData);
  }

  async update(id: string, data: Partial<z.infer<typeof this.schema>>): Promise<void> {
    const result = this.schema.partial().safeParse(data);
    if (!result.success) throw new Error(`Invalid data structure for update ${this.collectionName}: ${result.error.message}`);
    
    await updateDoc(doc(db, this.collectionName, id), result.data as DocumentData);
  }

  async delete(id: string): Promise<void> {
    await deleteDoc(doc(db, this.collectionName, id));
  }
}
