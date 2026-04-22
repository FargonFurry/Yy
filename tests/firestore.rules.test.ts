import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { describe, it, beforeAll } from 'vitest';

let testEnv;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "gen-lang-client-0857805503",
    firestore: {
        rules: readFileSync('firestore.rules', 'utf8')
    }
  });
});

describe('Firestore Security Rules', () => {
    it('should deny unauthorized reads to papers', async () => {
        const unauthed = testEnv.unauthenticatedContext();
        await assertFails(unauthed.firestore().collection('papers').get());
    });
});
