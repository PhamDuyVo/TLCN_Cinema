package com.cinema.booking.repository;

import com.cinema.booking.entity.MediaAsset;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MediaAssetRepository extends JpaRepository<MediaAsset, String> {
    List<MediaAsset> findByStatusNotOrderByCreatedAtDesc(MediaAsset.Status status);
    Optional<MediaAsset> findByIdAndStatus(String id, MediaAsset.Status status);
    Optional<MediaAsset> findByObjectKey(String objectKey);
}
