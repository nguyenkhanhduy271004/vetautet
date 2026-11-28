import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

// Refresh tokens are stored hashed (sha256) so a leaked DB dump alone cannot be replayed as a
// session; revoking one just flips `revoked`, which is cheap to check on every /auth/refresh call.
@Entity({ name: 'refresh_token' })
export class RefreshToken {

    @PrimaryGeneratedColumn()
    id: number;

    @Index()
    @Column({ name: 'user_id', type: 'int' })
    userId: number;

    @Index({ unique: true })
    @Column({ name: 'token_hash', type: 'varchar', length: 64 })
    tokenHash: string;

    @Column({ name: 'expires_at', type: 'timestamp' })
    expiresAt: Date;

    @Column({ type: 'boolean', default: false })
    revoked: boolean;

    @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
    createdAt: Date;
}
