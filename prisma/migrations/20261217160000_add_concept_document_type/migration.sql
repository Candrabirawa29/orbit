-- Add CONCEPT to DocumentType enum for dedicated "Konsep Pengetahuan" documents using the full Word Editor
ALTER TYPE "DocumentType" ADD VALUE IF NOT EXISTS 'CONCEPT';
