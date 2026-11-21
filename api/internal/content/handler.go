package content

import (
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/ZevixQuatol/whole-zone/api/internal/account"
	appweb "github.com/ZevixQuatol/whole-zone/api/internal/web"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

type Handler struct{ service *Service }

func NewHandler(service *Service) *Handler { return &Handler{service: service} }

func (h *Handler) RegisterRoutes(api *gin.RouterGroup, access *account.Handler) {
	contents := api.Group("/contents")
	contents.GET("", h.list)
	contents.POST("", access.Auth(), access.CSRF(), h.create)
	contents.GET("/:slug", h.detail)
	contents.DELETE("/:slug", access.Auth(), access.CSRF(), h.delete)
	contents.GET("/:slug/replies", h.replies)
	contents.POST("/:slug/replies", access.Auth(), access.CSRF(), h.reply)
}

func (h *Handler) list(c *gin.Context) {
	domainID, ok := optionalID(c, "domainId")
	if !ok {
		return
	}
	pointID, ok := optionalID(c, "pointId")
	if !ok {
		return
	}
	limit, _ := strconv.Atoi(c.Query("limit"))
	items, err := h.service.List(c.Request.Context(), c.Query("q"), domainID, pointID, limit)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": responses(items)})
}

func (h *Handler) detail(c *gin.Context) {
	item, err := h.service.Detail(c.Request.Context(), c.Param("slug"))
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, responseOf(item))
}

func (h *Handler) create(c *gin.Context) {
	var input CreateInput
	if !bind(c, &input) {
		return
	}
	item, err := h.service.Create(c.Request.Context(), account.Current(c).User, input)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"content": responseOf(item)})
}

func (h *Handler) delete(c *gin.Context) {
	if err := h.service.Delete(c.Request.Context(), account.Current(c).User, c.Param("slug")); err != nil {
		h.fail(c, err)
		return
	}
	c.Status(http.StatusNoContent)
}

func (h *Handler) replies(c *gin.Context) {
	limit, _ := strconv.Atoi(c.Query("limit"))
	items, err := h.service.Replies(c.Request.Context(), c.Param("slug"), limit)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusOK, gin.H{"items": responses(items)})
}

func (h *Handler) reply(c *gin.Context) {
	var input ReplyInput
	if !bind(c, &input) {
		return
	}
	item, err := h.service.Reply(c.Request.Context(), account.Current(c).User, c.Param("slug"), input)
	if err != nil {
		h.fail(c, err)
		return
	}
	c.JSON(http.StatusCreated, gin.H{"reply": responseOf(item)})
}

func bind(c *gin.Context, input any) bool {
	if err := c.ShouldBindJSON(input); err != nil {
		appweb.Abort(c, http.StatusBadRequest, "INVALID_JSON", "请求格式错误")
		return false
	}
	return true
}

func optionalID(c *gin.Context, key string) (*uuid.UUID, bool) {
	value := strings.TrimSpace(c.Query(key))
	if value == "" {
		return nil, true
	}
	id, err := uuid.Parse(value)
	if err != nil {
		appweb.Abort(c, http.StatusUnprocessableEntity, "INVALID_ID", key+" 无效")
		return nil, false
	}
	return &id, true
}

func (h *Handler) fail(c *gin.Context, err error) {
	var validation ValidationError
	switch {
	case errors.Is(err, ErrNotFound):
		appweb.Abort(c, http.StatusNotFound, "CONTENT_NOT_FOUND", "内容不存在")
	case errors.Is(err, ErrConflict):
		appweb.Abort(c, http.StatusConflict, "CONTENT_CONFLICT", "内容标识冲突，请重试")
	case errors.Is(err, ErrForbidden):
		appweb.Abort(c, http.StatusForbidden, "CONTENT_FORBIDDEN", "只能删除自己发布的内容")
	case errors.Is(err, ErrPoint):
		appweb.Abort(c, http.StatusUnprocessableEntity, "CONTENT_POINT_INVALID", "内容寰点不存在或已经失效")
	case errors.Is(err, ErrDomain):
		appweb.Abort(c, http.StatusUnprocessableEntity, "CONTENT_DOMAIN_INVALID", "归属域不存在")
	case errors.Is(err, ErrDomainMember):
		appweb.Abort(c, http.StatusForbidden, "DOMAIN_MEMBERSHIP_REQUIRED", "加入域后才能在其中发布或回复")
	case errors.As(err, &validation):
		appweb.Abort(c, http.StatusUnprocessableEntity, "VALIDATION_FAILED", validation.Message)
	default:
		appweb.Abort(c, http.StatusInternalServerError, "INTERNAL_ERROR", "系统暂时无法处理内容请求")
	}
}

type response struct {
	ID           uuid.UUID       `json:"id"`
	Slug         string          `json:"slug"`
	Title        string          `json:"title"`
	BodyMD       string          `json:"bodyMd"`
	Summary      string          `json:"summary"`
	Author       authorResponse  `json:"author"`
	Domain       *domainResponse `json:"domain,omitempty"`
	ParentID     *uuid.UUID      `json:"parentId,omitempty"`
	ReviewStatus ReviewStatus    `json:"reviewStatus"`
	ReviewedAt   *time.Time      `json:"reviewedAt,omitempty"`
	ReplyCount   int64           `json:"replyCount"`
	Points       []pointResponse `json:"points"`
	CreatedAt    time.Time       `json:"createdAt"`
	UpdatedAt    time.Time       `json:"updatedAt"`
}

type authorResponse struct {
	ID     uuid.UUID `json:"id"`
	Handle string    `json:"handle"`
	Name   string    `json:"name"`
}

type domainResponse struct {
	ID   uuid.UUID `json:"id"`
	Slug string    `json:"slug"`
	Name string    `json:"name"`
}

type pointResponse struct {
	ID        uuid.UUID `json:"id"`
	Slug      string    `json:"slug"`
	Name      string    `json:"name"`
	Origin    string    `json:"origin"`
	Authority string    `json:"authority"`
}

func responseOf(item Detail) response {
	points := make([]pointResponse, 0, len(item.Points))
	for _, point := range item.Points {
		points = append(points, pointResponse{
			ID: point.ID, Slug: point.Slug, Name: point.Name,
			Origin: point.Origin, Authority: point.Authority,
		})
	}
	result := response{
		ID: item.Content.ID, Slug: item.Content.Slug, Title: item.Content.Title,
		BodyMD: item.Content.BodyMD, Summary: markdownSummary(item.Content.BodyMD),
		Author: authorResponse{
			ID: item.Content.Author.ID, Handle: item.Content.Author.Handle, Name: item.Content.Author.Name,
		},
		ParentID:     item.Content.ParentID,
		ReviewStatus: item.Content.ReviewStatus, ReviewedAt: item.Content.ReviewedAt,
		ReplyCount: item.Content.ReplyCount, Points: points,
		CreatedAt: item.Content.CreatedAt, UpdatedAt: item.Content.UpdatedAt,
	}
	if item.Content.Domain != nil {
		result.Domain = &domainResponse{
			ID: item.Content.Domain.ID, Slug: item.Content.Domain.Slug, Name: item.Content.Domain.Name,
		}
	}
	return result
}

func responses(items []Detail) []response {
	result := make([]response, 0, len(items))
	for _, item := range items {
		result = append(result, responseOf(item))
	}
	return result
}

func markdownSummary(markdown string) string {
	cleaned := strings.Map(func(r rune) rune {
		if strings.ContainsRune("#*_>`~[]()!", r) {
			return ' '
		}
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, markdown)
	runes := []rune(strings.Join(strings.Fields(cleaned), " "))
	if len(runes) > 180 {
		return string(runes[:180]) + "…"
	}
	return string(runes)
}
