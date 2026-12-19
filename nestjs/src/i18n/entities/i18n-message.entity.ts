import { Column, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** One translated string: (key, locale) is unique. Admins can edit values at runtime. */
@Entity({ name: 'i18n_message' })
@Index('uq_i18n_message_key_locale', ['key', 'locale'], { unique: true })
export class I18nMessage {
  @PrimaryGeneratedColumn()
  id: number;

  // `key` is a reserved word in MySQL, hence the column name.
  @Column({ name: 'msg_key', type: 'varchar', length: 191 })
  key: string;

  @Column({ type: 'varchar', length: 10 })
  locale: string;

  @Column({ type: 'text' })
  value: string;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  updatedAt: Date;
}
