package com.vetautet.ddd.infrastructure.persistence.mapper;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

// ${} is unavoidable for table names; safe only because names come from validated PartitionKey + TableNames constants.
@Mapper
public interface PartitionDdlMapper {

    @Select("SELECT COUNT(1) FROM information_schema.tables "
            + "WHERE table_schema = DATABASE() AND table_name = #{tableName}")
    int tableExists(@Param("tableName") String tableName);

    @Update("CREATE TABLE IF NOT EXISTS `${tableName}` LIKE `${templateName}`")
    void createTableLikeTemplate(@Param("tableName") String tableName,
                                 @Param("templateName") String templateName);

    @Update("DROP TABLE IF EXISTS `${tableName}`")
    void dropTable(@Param("tableName") String tableName);
}
