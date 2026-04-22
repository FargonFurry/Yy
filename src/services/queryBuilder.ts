import { 
  collection, 
  query, 
  where, 
  orderBy, 
  limit, 
  getDocs,
  QueryConstraint,
  WhereFilterOp
} from 'firebase/firestore';
import { db } from '../services/firebase';
import { z } from 'zod';

export class QueryBuilder<T extends z.ZodRawShape> {
  private constraints: QueryConstraint[] = [];

  constructor(private collectionName: string, private schema: z.ZodObject<T>) {}

  where(field: keyof T, op: WhereFilterOp, value: any): this {
    this.constraints.push(where(field as string, op, value));
    return this;
  }

  orderBy(field: keyof T, direction: 'asc' | 'desc' = 'asc'): this {
    this.constraints.push(orderBy(field as string, direction));
    return this;
  }

  limit(count: number): this {
    this.constraints.push(limit(count));
    return this;
  }

  async execute(): Promise<z.infer<typeof this.schema>[]> {
    const q = query(collection(db, this.collectionName), ...this.constraints);
    const snap = await getDocs(q);
    
    return snap.docs.map(doc => {
      const result = this.schema.safeParse({ id: doc.id, ...doc.data() });
      if (!result.success) throw new Error(`Query validation failed for ${this.collectionName}: ${result.error.message}`);
      return result.data;
    });
  }
}
