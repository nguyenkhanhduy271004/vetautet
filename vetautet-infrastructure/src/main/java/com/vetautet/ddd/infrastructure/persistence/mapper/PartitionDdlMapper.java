package com.vetautet.ddd.infrastructure.persistence.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

/**
 * DDL used to roll monthly partitions forward.
 *
 * <p>{@code ${}} is required here - MySQL does not accept a bind parameter as a table name. It is
 * safe because every name comes from {@link com.vetautet.ddd.domain.model.valueobject.PartitionKey}
 * (validated {@code ^\d{6}$}) plus a constant from
 * {@link com.vetautet.ddd.infrastructure.persistence.partition.TableNames}.
 */
@Mapper
public interface PartitionDdlMapper {

    @Select("SELECT COUNT(1) FROM information_schema.tables "
            + "WHERE table_schema = DATABASE() AND table_name = #{tableName}")
    int tableExists(@Param("tableName") String tableName);

    /** Clone from the template so every month has identical schema, indexes and constraints. */
    @Update("CREATE TABLE IF NOT EXISTS `${tableName}` LIKE `${templateName}`")
    void createTableLikeTemplate(@Param("tableName") String tableName,
                                 @Param("templateName") String templateName);

    @Update("DROP TABLE IF EXISTS `${tableName}`")
    void dropTable(@Param("tableName") String tableName);
}
