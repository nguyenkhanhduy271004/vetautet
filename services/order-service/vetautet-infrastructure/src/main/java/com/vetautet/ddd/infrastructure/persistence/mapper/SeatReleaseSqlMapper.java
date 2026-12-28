package com.vetautet.ddd.infrastructure.persistence.mapper;

import com.vetautet.ddd.domain.model.entity.SeatRelease;
import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import java.util.List;

@Mapper
public interface SeatReleaseSqlMapper {

    @Insert("INSERT INTO seat_release (release_key, ticket_item_id, user_id, seat_numbers) "
            + "VALUES (#{r.releaseKey}, #{r.ticketItemId}, #{r.userId}, #{r.seatNumbers})")
    int insert(@Param("r") SeatRelease release);

    @Select("SELECT release_key AS releaseKey, ticket_item_id AS ticketItemId, user_id AS userId, seat_numbers AS seatNumbers "
            + "FROM seat_release ORDER BY created_at LIMIT #{limit}")
    List<SeatRelease> find(@Param("limit") int limit);

    @Delete("DELETE FROM seat_release WHERE release_key = #{key}")
    int delete(@Param("key") String key);
}
