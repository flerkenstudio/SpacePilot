pub mod duplicates;
pub mod recommendations;
pub mod storage;

use crate::models::*;
use crate::storage::Database;
use anyhow::Result;
use std::sync::Arc;

pub struct Analyzer {
    db: Arc<Database>,
}

impl Analyzer {
    pub fn new(db: Arc<Database>) -> Self {
        Self { db }
    }

    pub async fn analyze_storage(&self, scan_session_id: i64) -> Result<Vec<CategoryStats>> {
        self.db.get_category_stats(scan_session_id).await
    }

    pub async fn find_large_files(
        &self,
        scan_session_id: i64,
        threshold: u64,
        limit: i64,
    ) -> Result<Vec<LargeFile>> {
        self.db
            .get_large_files(scan_session_id, threshold, limit)
            .await
    }

    pub async fn find_duplicates(
        &self,
        scan_session_id: i64,
        min_size: u64,
    ) -> Result<Vec<DuplicateGroup>> {
        duplicates::find_duplicates(&self.db, scan_session_id, min_size).await
    }

    pub async fn generate_recommendations(
        &self,
        scan_session_id: i64,
    ) -> Result<Vec<Recommendation>> {
        recommendations::generate_recommendations(&self.db, scan_session_id).await
    }
}
